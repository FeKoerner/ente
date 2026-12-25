import { GalleryActionMenu } from "@/components/gallery/GalleryActionMenu";
import {
    setLocalFilters,
    setRatingSort,
    useLocalRatingsSnapshot,
} from "@/services/local-ratings";
import {
    allFlags,
    allRatings,
    flagColors,
    hasLocalFilters,
    noLocalFilters,
    pick,
    reject,
    unflagged,
} from "@/utils/local-ratings";
import { Sorting05Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import { Chip, Stack, Typography } from "@mui/material";
import { thumbnailGridPadding } from "ente-new/photos/components/utils/thumbnail-grid-layout";
import { t } from "i18next";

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
    const { filters, sort } = useLocalRatingsSnapshot();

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
                                    flags: toggled(filters.flags, flag),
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
                            icon={rating ? <StarRoundedIcon /> : undefined}
                            label={rating || t("unrated")}
                            onClick={() =>
                                setLocalFilters({
                                    ...filters,
                                    ratings: toggled(filters.ratings, rating),
                                })
                            }
                        />
                    );
                })}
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

const toggled = <T,>(values: readonly T[], value: T) =>
    values.includes(value)
        ? values.filter((v) => v != value)
        : [...values, value];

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
