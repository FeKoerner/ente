import { GalleryActionMenu } from "@/components/gallery/GalleryActionMenu";
import {
    setIncludeHigherRatings,
    setLocalFilters,
    setRatingSort,
    useLocalRatingsSnapshot,
} from "@/services/local-ratings";
import {
    allFlags,
    allRatings,
    flagColors,
    hasLocalFilters,
    invertRatingFilter,
    noLocalFilters,
    pick,
    reject,
    toggleRatingFilter,
    unflagged,
    type LocalFlag,
} from "@/utils/local-ratings";
import { Sorting05Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import { Chip, Stack, Typography } from "@mui/material";
import { useBaseContext } from "ente-base/context";
import { thumbnailGridPadding } from "ente-new/photos/components/utils/thumbnail-grid-layout";
import { t } from "i18next";
import { RatingStar } from "./RatingStars";

interface RatingBarProps {
    shownCount: number;
    totalCount: number;
    onSelectFiltered: () => void;
}

export const RatingBar: React.FC<RatingBarProps> = ({
    shownCount,
    totalCount,
    onSelectFiltered,
}) => {
    const { filters, includeHigher, sort } = useLocalRatingsSnapshot();
    const { onGenericError } = useBaseContext();
    const handleToggleIncludeHigher = () =>
        void setIncludeHigherRatings(!includeHigher).catch(onGenericError);

    return (
        <Stack
            direction="row"
            sx={{
                flexShrink: 0,
                flexWrap: "wrap",
                alignItems: "center",
                gap: 1,
                px: `${thumbnailGridPadding}px`,
                pb: 1,
            }}
        >
            <Chip
                size="small"
                clickable
                color={filters.favoritesOnly ? "primary" : "default"}
                aria-pressed={filters.favoritesOnly}
                icon={<RatingStar size={14} isFilled={false} />}
                label={t("favorites")}
                onClick={() =>
                    setLocalFilters({
                        ...filters,
                        favoritesOnly: !filters.favoritesOnly,
                    })
                }
            />
            <Stack
                direction="row"
                role="group"
                aria-label={t("filter_by_flag")}
                sx={{ gap: 0.5 }}
            >
                {allFlags.map((flag) => {
                    const isSelected = filters.flags.includes(flag);
                    return (
                        <Chip
                            key={flag}
                            size="small"
                            clickable
                            color={isSelected ? "primary" : "default"}
                            aria-pressed={isSelected}
                            icon={flagIcons[flag]}
                            label={t(flagLabels[flag])}
                            onClick={() =>
                                setLocalFilters({
                                    ...filters,
                                    flags: toggledFlag(filters.flags, flag),
                                })
                            }
                        />
                    );
                })}
            </Stack>
            <Stack
                direction="row"
                role="group"
                aria-label={t("filter_by_rating")}
                sx={{ gap: 0.5 }}
            >
                {allRatings.map((rating) => {
                    const isSelected = filters.ratings.includes(rating);
                    return (
                        <Chip
                            key={rating}
                            size="small"
                            clickable
                            color={isSelected ? "primary" : "default"}
                            aria-pressed={isSelected}
                            aria-label={
                                rating
                                    ? t("rating_stars", { count: rating })
                                    : undefined
                            }
                            icon={rating ? <RatingStar size={14} /> : undefined}
                            label={rating || t("unrated")}
                            onClick={() =>
                                setLocalFilters({
                                    ...filters,
                                    ratings: toggleRatingFilter(
                                        filters.ratings,
                                        rating,
                                        includeHigher,
                                    ),
                                })
                            }
                        />
                    );
                })}
                <Chip
                    size="small"
                    variant="outlined"
                    aria-pressed={includeHigher}
                    icon={includeHigher ? <CheckRoundedIcon /> : undefined}
                    label={t("include_higher_ratings")}
                    onClick={handleToggleIncludeHigher}
                />
                <Chip
                    size="small"
                    variant="outlined"
                    label={t("invert_ratings")}
                    disabled={
                        !filters.ratings.length ||
                        filters.ratings.length == allRatings.length
                    }
                    onClick={() =>
                        setLocalFilters({
                            ...filters,
                            ratings: invertRatingFilter(filters.ratings),
                        })
                    }
                />
            </Stack>
            {hasLocalFilters(filters) && (
                <>
                    <Typography
                        variant="small"
                        role="status"
                        sx={{ color: "text.muted" }}
                    >
                        {t("filtered_count", {
                            shown: shownCount,
                            total: totalCount,
                        })}
                    </Typography>
                    <Chip
                        size="small"
                        variant="outlined"
                        label={t("select_filtered")}
                        disabled={!shownCount}
                        onClick={onSelectFiltered}
                    />
                    <Chip
                        size="small"
                        variant="outlined"
                        label={t("clear_filter")}
                        onClick={() => setLocalFilters(noLocalFilters)}
                    />
                </>
            )}
            <Stack sx={{ marginInlineStart: "auto" }}>
                <GalleryActionMenu
                    label={t("sort_by_rating")}
                    icon={<HugeiconsIcon icon={Sorting05Icon} />}
                    items={[
                        {
                            label: t("default_order"),
                            selected: !sort,
                            onClick: () => setRatingSort(undefined),
                        },
                        {
                            label: t("highest_rated_first"),
                            selected: sort == "highest",
                            onClick: () => setRatingSort("highest"),
                        },
                        {
                            label: t("lowest_rated_first"),
                            selected: sort == "lowest",
                            onClick: () => setRatingSort("lowest"),
                        },
                    ]}
                />
            </Stack>
        </Stack>
    );
};

const toggledFlag = (flags: readonly LocalFlag[], flag: LocalFlag) =>
    flags.includes(flag) ? flags.filter((f) => f != flag) : [...flags, flag];

const flagLabels = {
    [pick]: "flag_picked",
    [reject]: "flag_rejected",
    [unflagged]: "unflagged",
} as const;

const flagIcons = {
    [pick]: <FlagRoundedIcon style={{ color: flagColors[pick] }} />,
    [reject]: <CancelRoundedIcon style={{ color: flagColors[reject] }} />,
    [unflagged]: undefined,
};
