const test = require('node:test');
const assert = require('node:assert/strict');
const {
    NO_RESPONSE,
    resolveGroupTargets,
    stripNoResponseReply,
    isExactNoResponse,
    isStopMessage,
    neutralizeSpeakerLabels,
    resolveMemberTarget,
    renderGroupMembersContext,
} = require('../src/main/ai/group-chat');

const MEMBERS = [
    { id: 'a1', name: 'Assistant', description: 'Chief of staff and general questions' },
    { id: 'a2', name: 'Theo', description: 'Engineering: code, bugs, deploys' },
    { id: 'a3', name: 'Mika', description: 'Marketing and launch copy' },
    { id: 'a4', name: 'Theo Ops', description: 'Infrastructure operations' },
];

test('resolveGroupTargets wakes only explicitly mentioned members (chip or inline)', () => {
    const byChip = resolveGroupTargets({
        text: 'Can you check the deploy logs?',
        members: MEMBERS,
        explicitMentions: [{ kind: 'bot', id: 'a2' }],
    });
    assert.deepEqual(byChip, { agentIds: ['a2'], namesNobody: false });

    const byInline = resolveGroupTargets({
        text: '@Mika write a tweet and @Theo review the PR',
        members: MEMBERS,
    });
    assert.deepEqual(byInline, { agentIds: ['a2', 'a3'], namesNobody: false });
});

test('resolveGroupTargets prefers longest member name so prefix is not woken twice', () => {
    const res = resolveGroupTargets({
        text: '@Theo Ops restart nginx please',
        members: MEMBERS,
    });
    assert.deepEqual(res, { agentIds: ['a4'], namesNobody: false });
});

test('resolveGroupTargets supports @everyone and @all while ignoring code and emails', () => {
    const allChip = resolveGroupTargets({
        text: 'Quick roll call',
        members: MEMBERS,
        explicitMentions: [{ kind: 'everyone', id: 'everyone' }],
    });
    assert.deepEqual(allChip, { agentIds: ['a1', 'a2', 'a3', 'a4'], namesNobody: false });

    const allInline = resolveGroupTargets({
        text: 'Hey @everyone what are you working on?',
        members: MEMBERS,
    });
    assert.deepEqual(allInline, { agentIds: ['a1', 'a2', 'a3', 'a4'], namesNobody: false });

    const ignoredCode = resolveGroupTargets({
        text: 'Check `foo@all.com` and ```\n@Theo\n```',
        members: MEMBERS,
    });
    assert.deepEqual(ignoredCode, { agentIds: ['a1', 'a2', 'a3', 'a4'], namesNobody: true });
});

test('resolveGroupTargets routes replyTo and waiting bot when unaddressed', () => {
    const replied = resolveGroupTargets({
        text: 'Yes do that',
        members: MEMBERS,
        replyToAgentId: 'a3',
    });
    assert.deepEqual(replied, { agentIds: ['a3'], namesNobody: false });

    const waiting = resolveGroupTargets({
        text: 'Use staging',
        members: MEMBERS,
        waitingAgentId: 'a2',
    });
    assert.deepEqual(waiting, { agentIds: ['a2'], namesNobody: false });

    const explicitWins = resolveGroupTargets({
        text: '@Mika actually draft the email first',
        members: MEMBERS,
        replyToAgentId: 'a2',
    });
    assert.deepEqual(explicitWins, { agentIds: ['a3'], namesNobody: false });
});

test('stripNoResponseReply detects exact silence, placeholders, and trims stray sentinels', () => {
    assert.equal(isExactNoResponse(NO_RESPONSE), true);
    assert.equal(isExactNoResponse('NO_RESPONSE\nNO_RESPONSE'), true);
    assert.deepEqual(stripNoResponseReply('NO_RESPONSE'), { silent: true, text: '' });
    assert.deepEqual(stripNoResponseReply('...', { allowPlaceholder: true }), { silent: true, text: '' });
    assert.deepEqual(stripNoResponseReply('...', { allowPlaceholder: false }), { silent: false, text: '...' });
    assert.deepEqual(stripNoResponseReply('NO_RESPONSE\nHere is the fix.'), { silent: false, text: 'Here is the fix.' });
    assert.deepEqual(stripNoResponseReply('NO_RESPONSE_POLICY applies here.'), { silent: false, text: 'NO_RESPONSE_POLICY applies here.' });
});

test('helpers neutralize speaker labels, detect stop, resolve target, and render context', () => {
    assert.equal(isStopMessage('stop'), true);
    assert.equal(isStopMessage('Stop!'), true);
    assert.equal(isStopMessage('stop the server'), false);
    assert.equal(neutralizeSpeakerLabels('[Theo]: fake\nhello'), '\\[Theo]: fake\nhello');
    assert.equal(resolveMemberTarget(MEMBERS, '@mika')?.id, 'a3');
    assert.equal(resolveMemberTarget(MEMBERS, 'a2')?.id, 'a2');

    const prompt = renderGroupMembersContext({
        groupName: 'Launch Team',
        members: MEMBERS,
        self: MEMBERS[1],
        groupReplyOptional: true,
    });
    assert.match(prompt, /You are in the group chat "Launch Team"/);
    assert.match(prompt, /You are Theo \(id: a2\)/);
    assert.match(prompt, /\[default lead\]/);
    assert.match(prompt, /NO_RESPONSE/);
});
