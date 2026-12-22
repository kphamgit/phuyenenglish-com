import { useState, type ReactNode } from "react";
import { FaAngleDoubleLeft, FaAngleDoubleRight } from "react-icons/fa";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { LevelProps } from "./Level";
import { useSelector } from "react-redux";
import type { RootState } from "../redux/store";

// The level panel's color, which the selected level tab shares.
const LEVEL_PANEL = "bg-sky-50";

// The level tabs and, under them, the selected level's panel. The tabs look like the Playground /
// Learn tabs: the selected one has the panel's color (LEVEL_PANEL), the others are darker.
// With nothing open (/), the panel is the level's page: a box per level, a pyramid with level 1 at the
// bottom, each with its row of category buttons: the higher levels' dimmed and not clickable. With
// a units or quiz page open (children: the routes under /categories/<id>/), the panel shows that
// page, under a line with the level's description and the category's name. Clicking a tab, or the
// units page's "‹ Back" (Category.tsx), opens the level page.
// userLevel: the student's level (teacher app → Users). The Level with that level number is theirs:
// marked "your level", and selected when the student hasn't picked another one. A student may open
// their own level and the ones below it, not the ones above (all of them until userLevel is known).
// allLevelsOpen (student staff): every level can be opened, none dimmed.
// showDescriptions (student staff): on the level page, each level's row has an arrow on the panel's
// right edge (like the chat box's) that slides its description out, and back.
export default function Navbar({ levels, userLevel = null, allLevelsOpen = false, showDescriptions = false, onShowAssignments, disabled = false, children }: { role: string; levels: LevelProps[] | null; userLevel?: number | null; allLevelsOpen?: boolean; showDescriptions?: boolean; onShowAssignments?: () => void; disabled?: boolean; children?: ReactNode }) {
    const pendingAssignments = useSelector((state: RootState) => state.pendingAssignments.assignments);
    const navigate = useNavigate();
    const { pathname } = useLocation();
    // The level whose tab was clicked last; null = none yet.
    const [chosenLevel, setChosenLevel] = useState<number | null>(null);
    // showDescriptions: the levels whose description is open (all closed at first).
    const [openDescriptions, setOpenDescriptions] = useState<number[]>([]);

    // Every units/quiz page is under /categories/<id>/; its level is the one listing that category.
    const categoryId = Number(pathname.match(/^\/categories\/(\d+)/)?.[1]);
    const pageLevel = levels?.find((level) => level.categories?.some((c) => c.id === categoryId))?.id ?? null;
    const onLevelPage = pathname === "/";
    // The category whose units are shown (/categories/<id> itself, not one of its quizzes).
    const onCategoryPage = /^\/categories\/\d+\/?$/.test(pathname);
    // The student's own level, by its level number.
    const myLevel = userLevel === null ? null : levels?.find((level) => level.level_number === userLevel)?.id ?? null;
    // Their own level and the ones below it; every level for student staff (allLevelsOpen).
    const canOpen = (level: LevelProps) => allLevelsOpen || userLevel === null || level.level_number <= userLevel;
    // A level picked before (e.g. one above theirs, picked before their level was known) only counts if it may be opened.
    const pickedLevel = levels?.find((level) => level.id === chosenLevel && canOpen(level))?.id ?? null;
    // The selected tab: the open page's level; on the level page, the one clicked, else theirs.
    const selectedLevel = (onLevelPage ? null : pageLevel) ?? pickedLevel ?? myLevel;
    const shownLevel = levels?.find((level) => level.id === selectedLevel) ?? null;
    const title = shownLevel ? `${shownLevel.name}${shownLevel.id === myLevel ? " (your level)" : ""}` : "";
    const categories = [...(shownLevel?.categories ?? [])].sort((a, b) => a.category_number - b.category_number);
    // Highest level on top, level 1 at the bottom.
    const stackedLevels = [...(levels ?? [])].sort((a, b) => b.level_number - a.level_number);
    // The category of the open units or quiz page (/categories/<id>/...).
    const pageCategory = onLevelPage ? null : categories.find((c) => c.id === categoryId) ?? null;
    const currentCategory = onCategoryPage ? pageCategory : null;

    const openLevel = (levelId: number) => {
        setChosenLevel(levelId);
        if (!onLevelPage) navigate("/");
    };

    // showDescriptions: each level's description slides out from the right edge of the panel, on that
    // level's row. Closed, it's a tab with « stuck to the edge (as the chat box); open, a box with »
    // from the row's top down, as big as its text needs (up to 70% of the screen's height, then it
    // scrolls): it may cover the category buttons and the rows below. Several can be open at once.
    const toggleDescription = (levelId: number) =>
        setOpenDescriptions((ids) => (ids.includes(levelId) ? ids.filter((id) => id !== levelId) : [...ids, levelId]));

    // The level's page: a box per level, highest on top and level 1 at the bottom. The student's level
    // and the ones below it show a row of their category buttons; the levels above show theirs too,
    // dimmed and not clickable. The selected level has a ring.
    // Each level is a full-width row (so its description's arrow can stick to the panel's right edge),
    // with its box centered in it.
    // The name column is as wide as the longest level name plus the star (bold letters run about 1.1ch each), up to
    // 16rem; a longer name wraps onto the next line instead of running under the buttons.
    const longestName = Math.max(0, ...stackedLevels.map((l) => l.name.length));
    const nameColumnWidth = `min(${Math.ceil(longestName * 1.1) + 3}ch, 16rem)`;

    const levelPage = (
        <div className="flex flex-1 flex-col justify-center gap-3 py-6">
            {/* Two columns: the level names, then a stair-step pyramid of boxes, each wider than the one
                above it, from half the width at the top to the full width at the bottom (level 1), all
                lined up on the left. */}
            {stackedLevels.map((level, index) => {
                const width = stackedLevels.length > 1 ? 50 + (50 * index) / (stackedLevels.length - 1) : 100;
                const dimmed = !canOpen(level);  // above the student's level
                const levelCategories = [...(level.categories ?? [])].sort((a, b) => a.category_number - b.category_number);
                const descriptionOpen = openDescriptions.includes(level.id);
                return (
                    <div key={level.id} className="relative flex w-full justify-center px-10">
                        <div className="flex w-full max-w-4xl items-center gap-4">
                            {/* Column 1: the level's name. */}
                            <div style={{ width: nameColumnWidth }}
                                className={`shrink-0 break-words text-right text-base font-bold text-gray-800 ${dimmed ? "opacity-40" : ""}`}>
                                {level.id === myLevel && <span className="mr-1 text-amber-500" title="Your level" aria-label="(your level)">★</span>}
                                {level.name}
                            </div>
                            {/* Column 2: the level's box of category buttons (the stair-step pyramid). */}
                            <div className="flex min-w-0 flex-1 justify-start">
                            <div
                                style={{ width: `${width}%` }}
                                className={`flex items-center gap-4 rounded-lg bg-teal-100 px-5 py-2 text-gray-800 shadow-md transition hover:opacity-100 hover:grayscale-0 ${dimmed ? "opacity-40 grayscale" : ""} ${level.id === selectedLevel ? "ring-2 ring-sky-600" : ""}`}
                            >
                                {levelCategories.length === 0 ? (
                                    <p className="flex-1 text-left text-gray-600">Nothing in this level yet.</p>
                                ) : (
                                    <div className="flex flex-1 flex-wrap gap-2">
                                        {levelCategories.map((category) => dimmed ? (
                                            // Above the student's level: shown, but it can't be opened.
                                            <span key={category.id} aria-disabled="true" title="Above your level"
                                                className="cursor-not-allowed rounded-lg bg-[#40e0d0] px-3 py-1.5 text-sm font-semibold text-gray-900 shadow">
                                                {category.name}
                                            </span>
                                        ) : (
                                            <Link
                                                key={category.id}
                                                to={`/categories/${category.id}`}
                                                onClick={() => setChosenLevel(level.id)}
                                                className="rounded-lg bg-[#40e0d0] px-3 py-1.5 text-sm font-semibold text-gray-900 shadow transition hover:bg-[#2cc5b6] active:scale-95"
                                            >
                                                {category.name}
                                            </Link>
                                        ))}
                                    </div>
                                )}
                            </div>
                            </div>
                        </div>

                        {showDescriptions && (descriptionOpen ? (
                            <div className="absolute right-0 top-0 z-20 flex max-h-[70vh] w-[min(32rem,90%)] rounded-l-md border border-r-0 border-sky-300 bg-white shadow-xl"
                                role="region" aria-label={`${level.name} description`}>
                                <div className="min-w-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words p-3 text-left text-sm text-gray-700">
                                    {level.description?.trim() || <span className="italic text-gray-500">No description.</span>}
                                </div>
                                <button
                                    onClick={() => toggleDescription(level.id)}
                                    aria-label={`Close the ${level.name} description`}
                                    title="Close"
                                    className="flex w-6 shrink-0 items-center justify-center bg-sky-300 hover:bg-sky-400"
                                >
                                    <FaAngleDoubleRight />
                                </button>
                            </div>
                        ) : (
                            <button
                                onClick={() => toggleDescription(level.id)}
                                aria-label={`Open the ${level.name} description`}
                                title={`${level.name} description`}
                                className="absolute right-0 top-0 bottom-0 flex w-6 items-center justify-center rounded-l-md bg-sky-300 shadow-md hover:bg-sky-400"
                            >
                                <FaAngleDoubleLeft />
                            </button>
                        ))}
                    </div>
                );
            })}
        </div>
    );

    return (
        // Full width and the rest of the height, so the level's page can be centered.
        <div className="flex w-full flex-1 flex-col">
            <div
                className={`flex flex-wrap items-end justify-between gap-y-1 ${disabled ? "pointer-events-none opacity-50" : ""}`}
                title={disabled ? "Finish or use “Terminate Quiz” to leave the quiz first." : undefined}
            >
                {/* Scrolls sideways on a narrow screen when the tabs don't fit. */}
                <div role="tablist" aria-label="Levels" className="flex max-w-full items-end gap-1 overflow-x-auto">
                    {levels?.map((level) => {
                        // The levels above the student's can't be opened.
                        const locked = !canOpen(level);
                        return (
                        <button
                            key={level.id}
                            role="tab"
                            aria-selected={selectedLevel === level.id}
                            disabled={locked}
                            title={level.id === myLevel ? "Your level" : locked ? "Above your level" : undefined}
                            onClick={() => openLevel(level.id)}
                            // As the Playground / Learn tabs: the selected one is the panel's color.
                            className={`flex shrink-0 items-center whitespace-nowrap rounded-t-md px-3 py-2 text-sm font-semibold sm:px-4 ${selectedLevel === level.id ? `${LEVEL_PANEL} text-sky-900` : locked ? "cursor-not-allowed bg-[#40e0d0] text-gray-900 opacity-40" : "cursor-pointer bg-[#40e0d0] text-gray-900 hover:bg-[#2cc5b6]"}`}
                        >
                            {level.name}
                            {level.id === myLevel && (
                                <span className={`ml-1 ${selectedLevel === level.id ? "text-amber-500" : "text-amber-600"}`} aria-label="(your level)">★</span>
                            )}
                        </button>
                        );
                    })}
                </div>

                {pendingAssignments && pendingAssignments.length > 0 && (
                    <button
                        onClick={onShowAssignments}
                        className="mb-1 flex items-center gap-1 px-3 py-1 bg-red-100 border border-red-400 rounded text-sm font-medium text-red-700 hover:bg-red-200"
                    >
                        <span className="text-red-600">★</span>
                        Pending Assignments
                    </button>
                )}
            </div>
            <div className={`flex flex-1 flex-col rounded-b-md rounded-tr-md ${LEVEL_PANEL}`}>
                {onLevelPage ? levelPage : (
                    <>
                        {shownLevel?.description?.trim() && (
                            <div className="mx-auto my-2 max-w-3xl px-4 py-1 text-center text-base text-gray-800">
                                <span className="font-semibold">{title}:</span>{" "}
                                <span className="whitespace-pre-wrap">{shownLevel.description}</span>
                            </div>
                        )}
                        {/* The category's name; on a quiz page, a link back to its units (not clickable during
                            a quiz, like the tabs). The units page has a "‹ Back" to the level page (Category.tsx). */}
                        {pageCategory && (
                            <div className="mt-3 px-4 text-center">
                                {onCategoryPage ? (
                                    <h2 className="text-2xl font-bold text-sky-900">{pageCategory.name}</h2>
                                ) : disabled ? (
                                    <span className="text-xl font-bold text-sky-900 opacity-50"
                                        title="Finish or use “Terminate Quiz” to leave the quiz first.">{pageCategory.name}</span>
                                ) : (
                                    <Link to={`/categories/${pageCategory.id}`} title={`Back to ${pageCategory.name}`}
                                        className="text-xl font-bold text-sky-900 underline-offset-2 hover:underline">
                                        {pageCategory.name}
                                    </Link>
                                )}
                            </div>
                        )}
                        {currentCategory?.description?.trim() && (
                            <p className="mx-auto mt-1 max-w-3xl whitespace-pre-wrap px-4 text-center text-base text-gray-700">
                                {currentCategory.description}
                            </p>
                        )}
                        {children}
                    </>
                )}
            </div>
        </div>
    );
}
