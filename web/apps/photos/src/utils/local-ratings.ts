import type { EnteFile } from "ente-media/file";

/** The rating and flag of a file. They are independent of each other. */
export interface LocalMetadata {
    /** From 1 to 5, or 0 if unrated. */
    rating: number;
    flag: LocalFlag;
}

export type LocalFlag = typeof pick | typeof reject | typeof unflagged;

export const pick = 1;
export const reject = -1;
export const unflagged = 0;

export const allFlags = [pick, reject, unflagged] as const;

export const flagColors = { [pick]: "#4cd964", [reject]: "#ff6259" };

/** Has only the files that have a rating or a flag. */
export type LocalMetadataByID = ReadonlyMap<number, LocalMetadata>;

export const noLocalMetadata: LocalMetadata = { rating: 0, flag: unflagged };

export type RatingSort = "highest" | "lowest";

export const maxRating = 5;

/** Unrated (0) followed by each number of stars. */
export const allRatings = [0, 1, 2, 3, 4, 5];

export interface LocalFilters {
    /** The ratings to show; empty to show all. */
    ratings: readonly number[];
    /** The flags to show; empty to show all. */
    flags: readonly LocalFlag[];
    /** Show only Ente's favorites. */
    favoritesOnly: boolean;
}

export const noLocalFilters: LocalFilters = {
    ratings: [],
    flags: [],
    favoritesOnly: false,
};

export const hasLocalFilters = ({
    ratings,
    flags,
    favoritesOnly,
}: LocalFilters) => ratings.length > 0 || flags.length > 0 || favoritesOnly;

/**
 * The rating filter after switching one of its ratings on or off.
 *
 * With `includeHigher`, switching on a number of stars also switches on all the
 * higher ones. Switching off only ever affects the given rating.
 */
export const toggleRatingFilter = (
    ratings: readonly number[],
    rating: number,
    includeHigher: boolean,
) =>
    ratings.includes(rating)
        ? ratings.filter((r) => r != rating)
        : allRatings.filter(
              (r) =>
                  r == rating ||
                  ratings.includes(r) ||
                  (includeHigher && rating > 0 && r > rating),
          );

/** The rating filter that shows exactly the files that this one hides. */
export const invertRatingFilter = (ratings: readonly number[]) =>
    allRatings.filter((r) => !ratings.includes(r));

/**
 * Narrow files to those matching all of the rating, flag and favorite
 * filters, and optionally order them by rating.
 *
 * Files with the same rating retain their existing order, so the result is
 * deterministic for a given view.
 */
export const filterAndSortFiles = (
    files: EnteFile[],
    metadata: LocalMetadataByID,
    favoriteFileIDs: ReadonlySet<number>,
    filters: LocalFilters,
    sort: RatingSort | undefined,
) => {
    const of = ({ id }: EnteFile) => metadata.get(id) ?? noLocalMetadata;
    const { ratings, flags, favoritesOnly } = filters;
    const matching = hasLocalFilters(filters)
        ? files.filter((file) => {
              const { rating, flag } = of(file);
              return (
                  (!ratings.length || ratings.includes(rating)) &&
                  (!flags.length || flags.includes(flag)) &&
                  (!favoritesOnly || favoriteFileIDs.has(file.id))
              );
          })
        : files;
    if (!sort) return matching;
    const direction = sort == "highest" ? -1 : 1;
    return matching.toSorted(
        (a, b) => direction * (of(a).rating - of(b).rating),
    );
};

/** The rating and flag shared by all the files, undefined where they differ. */
export const commonLocalMetadata = (
    fileIDs: number[],
    metadata: LocalMetadataByID,
): Partial<LocalMetadata> => {
    const [first = noLocalMetadata, ...rest] = fileIDs.map(
        (id) => metadata.get(id) ?? noLocalMetadata,
    );
    return {
        rating: rest.every(({ rating }) => rating == first.rating)
            ? first.rating
            : undefined,
        flag: rest.every(({ flag }) => flag == first.flag)
            ? first.flag
            : undefined,
    };
};

const flagForKey: Partial<Record<string, LocalFlag>> = {
    p: pick,
    r: reject,
    u: unflagged,
};

/**
 * The change made by a number key or by P, R and U; undefined for other keys.
 *
 * Shift is deliberately allowed for numbers because some layouts, like French,
 * need it to type digits. Where they don't, it changes the key to something
 * else.
 */
export const localMetadataChangeForKeyEvent = ({
    key,
    altKey,
    ctrlKey,
    metaKey,
    shiftKey,
}: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">):
    Partial<LocalMetadata> | undefined => {
    if (altKey || ctrlKey || metaKey) return undefined;
    if (/^[0-5]$/.test(key)) return { rating: Number(key) };
    const flag = shiftKey ? undefined : flagForKey[key.toLowerCase()];
    return flag === undefined ? undefined : { flag };
};
