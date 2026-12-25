import { GalleryActionMenu } from "@/components/gallery/GalleryActionMenu";
import {
    setRatingFilter,
    setRatingSort,
    useLocalRatingsSnapshot,
} from "@/services/local-ratings";
import { allRatings } from "@/utils/local-ratings";
import { Sorting05Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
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
    const { filter, sort } = useLocalRatingsSnapshot();
    const toggle = (rating: number) =>
        setRatingFilter(
            filter.includes(rating)
                ? filter.filter((r) => r != rating)
                : [...filter, rating],
        );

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
                aria-label={t("filter_by_rating")}
                sx={{ gap: 0.5 }}
            >
                {allRatings.map((rating) => {
                    const isSelected = filter.includes(rating);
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
                            onClick={() => toggle(rating)}
                        />
                    );
                })}
            </Stack>
            {filter.length > 0 && (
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
                        onClick={() => setRatingFilter([])}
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
