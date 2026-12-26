import { useStacked } from './stacked';

/**
 * The panel every group of settings sits on.
 *
 * The padding comes in once the page is narrow enough that its rows have
 * stacked. 48px of it either side is a comfortable margin on a wide card and a
 * sixth of a narrow one, and by that point every pixel inside is being read.
 */
export default function SettingCard({ children, className = '' }) {
    const stacked = useStacked();

    return (
        <div
            data-setting-card=""
            className={`bg-[#f4f5f7] dark:bg-surface-control/75 rounded-[22px] ${stacked ? 'p-4' : 'p-6'} ${className}`}
        >
            {children}
        </div>
    );
}
