import type { EnteFile } from "ente-media/file";

export type LocalRatings = ReadonlyMap<number, number>;

export type RatingSort = "highest" | "lowest";

export const maxRating = 5;

/** Unrated (0) followed by each number of stars. */
export const allRatings = [0, 1, 2, 3, 4, 5];

/**
 * Narrow files to those having one of the given ratings (all if there are
 * none), and optionally order them by rating.
 *
 * Files with the same rating retain their existing order, so the result is
 * deterministic for a given view.
 */
export const filterAndSortByRating = (
    files: EnteFile[],
    ratings: LocalRatings,
    filter: readonly number[],
    sort: RatingSort | undefined,
) => {
    const ratingOf = ({ id }: EnteFile) => ratings.get(id) ?? 0;
    const matching = filter.length
        ? files.filter((file) => filter.includes(ratingOf(file)))
        : files;
    if (!sort) return matching;
    const direction = sort == "highest" ? -1 : 1;
    return matching.toSorted((a, b) => direction * (ratingOf(a) - ratingOf(b)));
};

/** The rating shared by all the files, or 0 if they differ. */
export const commonRating = (fileIDs: number[], ratings: LocalRatings) => {
    const rating = ratings.get(fileIDs[0]!) ?? 0;
    return fileIDs.every((id) => (ratings.get(id) ?? 0) == rating) ? rating : 0;
};

/**
 * The rating for a number key, or undefined for other keys.
 *
 * Shift is deliberately allowed because some layouts, like French, need it to
 * type digits. Where they don't, it changes the key to something else.
 */
export const ratingForKeyEvent = (
    event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey">,
) =>
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    /^[0-5]$/.test(event.key)
        ? Number(event.key)
        : undefined;
