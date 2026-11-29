/**
 * The project panel's two stores: each project's to-do list, and git in the
 * project's folders (status, diffs, a commit of only the picked files, and a
 * push, against a real repository in a temp folder).
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const todos = require('../src/main/todos');
const git = require('../src/main/git');

let passed = 0;
let failed = 0;
async function check(name, fn) {
    try {
        await fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.stack || error.message}`);
    }
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-project-panel-'));

function sh(cwd, ...args) {
    return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        env: {
            ...process.env,
            GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
            GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
        },
    });
}

(async () => {
    console.log('to-do lists');
    todos.setPath(path.join(temp, 'todos.json'));

    await check('each project has its own list', () => {
        todos.add('a', '  write   the release notes ');
        todos.add('b', 'other project');
        const a = todos.list('a');
        assert.deepStrictEqual(a.map(item => item.text), ['write the release notes']);
        assert.strictEqual(a[0].done, false);
        assert.deepStrictEqual(todos.list('b').map(item => item.text), ['other project']);
    });

    await check('tick, reword, clear the done ones, and it survives a reload', () => {
        const [first] = todos.add('a', 'second');
        todos.update('a', first.id, { done: true });
        const second = todos.list('a')[1];
        todos.update('a', second.id, { text: 'second, reworded' });
        todos.update('a', second.id, { text: '   ' });
        todos.setPath(path.join(temp, 'todos.json'));
        assert.deepStrictEqual(todos.list('a').map(item => [item.text, item.done]),
            [['write the release notes', true], ['second, reworded', false]]);
        todos.clearDone('a');
        assert.deepStrictEqual(todos.list('a').map(item => item.text), ['second, reworded']);
    });

    await check('an empty item is not added, and a deleted project loses its list', () => {
        todos.add('a', '   ');
        assert.strictEqual(todos.list('a').length, 1);
        todos.forget('b');
        assert.deepStrictEqual(todos.list('b'), []);
    });

    console.log('\ngit');

    const remote = path.join(temp, 'remote.git');
    const repo = path.join(temp, 'repo');
    sh(temp, 'init', '--bare', '-b', 'main', remote);
    fs.mkdirSync(repo);
    sh(repo, 'init', '-b', 'main');
    sh(repo, 'config', 'user.name', 'Test');
    sh(repo, 'config', 'user.email', 'test@example.invalid');
    fs.writeFileSync(path.join(repo, 'a.txt'), 'one\ntwo\nthree\n');
    fs.writeFileSync(path.join(repo, 'b.txt'), 'bee\n');
    sh(repo, 'add', '.');
    sh(repo, 'commit', '-m', 'first');
    sh(repo, 'remote', 'add', 'origin', remote);
    fs.mkdirSync(path.join(repo, 'src'));
    const project = { id: 'p', sandbox: { folders: [{ path: path.join(repo, 'src'), mode: 'rw' }] } };
    const root = fs.realpathSync(repo);

    await check('a folder inside a repository makes the repository the project\'s', async () => {
        const list = await git.repos(project);
        assert.deepStrictEqual(list.map(entry => entry.path), [root]);
        assert.strictEqual(list[0].name, 'repo');
    });

    await check('a repository that is not the project\'s is refused', async () => {
        await assert.rejects(git.status(project, temp), /not one of this project/);
    });

    await check('status: modified, new and deleted files, the branch, no upstream yet', async () => {
        fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n2\nthree\n');
        fs.writeFileSync(path.join(repo, 'src', 'new file.txt'), 'hello\n');
        fs.unlinkSync(path.join(repo, 'b.txt'));
        const answer = await git.status(project, root);
        assert.strictEqual(answer.branch.head, 'main');
        assert.strictEqual(answer.branch.upstream, '');
        assert.strictEqual(answer.hasRemote, true);
        const byPath = Object.fromEntries(answer.files.map(file => [file.path, file]));
        assert.strictEqual(byPath['a.txt'].worktree, 'M');
        assert.strictEqual(byPath['b.txt'].worktree, 'D');
        assert.strictEqual(byPath['src/new file.txt'].untracked, true);
    });

    await check('diffs: a change against the last commit, and a new file against nothing', async () => {
        const changed = await git.diff(project, root, 'a.txt');
        assert.strictEqual(changed.added, 1);
        assert.strictEqual(changed.removed, 1);
        assert.deepStrictEqual(changed.hunks[0].lines.map(line => line.type), ['same', 'remove', 'add', 'same']);
        const fresh = await git.diff(project, root, 'src/new file.txt', { untracked: true });
        assert.strictEqual(fresh.added, 1);
        assert.strictEqual(fresh.hunks[0].lines[0].text, 'hello');
    });

    await check('a commit takes only the picked files', async () => {
        const result = await git.commit(project, root, { message: 'change a, add new', paths: ['a.txt', 'src/new file.txt'] });
        assert.ok(result.summary.endsWith('change a, add new'));
        const left = (await git.status(project, root)).files.map(file => file.path);
        assert.deepStrictEqual(left, ['b.txt'], 'the deletion was not picked, so it is still there');
    });

    await check('a commit with no message or no files is refused', async () => {
        await assert.rejects(git.commit(project, root, { message: '  ', paths: ['b.txt'] }), /message/);
        await assert.rejects(git.commit(project, root, { message: 'x', paths: [] }), /No files/);
    });

    await check('the first push sets the upstream; ahead and behind follow it', async () => {
        await git.push(project, root);
        let answer = await git.status(project, root);
        assert.strictEqual(answer.branch.upstream, 'origin/main');
        assert.strictEqual(answer.branch.ahead, 0);
        await git.commit(project, root, { message: 'remove b', paths: ['b.txt'] });
        answer = await git.status(project, root);
        assert.strictEqual(answer.branch.ahead, 1);
        await git.push(project, root);
        answer = await git.status(project, root);
        assert.strictEqual(answer.branch.ahead, 0);
        assert.strictEqual(answer.files.length, 0);
        assert.strictEqual(sh(remote, 'log', '-1', '--format=%s', 'main').trim(), 'remove b');
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
})();
