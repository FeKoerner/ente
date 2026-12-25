import { useLocalRating } from "@/services/local-ratings";
import { maxRating } from "@/utils/local-ratings";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import { ButtonBase, Stack, styled } from "@mui/material";
import { t } from "i18next";

const stars = Array.from({ length: maxRating }, (_, i) => i + 1);

interface RatingStarsProps {
    rating: number;
    onChange: (rating: number) => void;
    size?: number;
}

/** Choosing the current rating again clears it. */
export const RatingStars: React.FC<RatingStarsProps> = ({
    rating,
    onChange,
    size = 22,
}) => (
    <Stack direction="row" role="group" aria-label={t("rating")}>
        {stars.map((star) => (
            <ButtonBase
                key={star}
                disableRipple
                aria-label={t("rate_stars", { count: star })}
                aria-pressed={star == rating}
                // Retain focus so that keyboard shortcuts continue to work.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onChange(star == rating ? 0 : star)}
                sx={{
                    p: "3px",
                    borderRadius: "6px",
                    color: star <= rating ? ratingColor : "inherit",
                    "&.Mui-focusVisible": { outline: "2px solid currentColor" },
                }}
            >
                <StarRoundedIcon
                    sx={{ fontSize: size, opacity: star <= rating ? 1 : 0.35 }}
                />
            </ButtonBase>
        ))}
    </Stack>
);

/** The rating of a file in the grid. Nothing is shown for unrated files. */
export const ThumbnailRating: React.FC<{ fileID: number; raised: boolean }> = ({
    fileID,
    raised,
}) => {
    const rating = useLocalRating(fileID);
    if (!rating) return null;
    return (
        <ThumbnailRating_
            role="img"
            aria-label={t("rating_stars", { count: rating })}
            style={{ bottom: raised ? 28 : 5 }}
        >
            {stars.slice(0, rating).map((star) => (
                <StarRoundedIcon key={star} sx={{ fontSize: 13 }} />
            ))}
        </ThumbnailRating_>
    );
};

export const ViewerRating: React.FC<{
    fileID: number;
    onChange: (rating: number) => void;
}> = ({ fileID, onChange }) => {
    const rating = useLocalRating(fileID);
    if (rating === undefined) return null;
    return <RatingStars {...{ rating, onChange }} size={24} />;
};

// Amber, unlike the white star of Ente's favorites.
const ratingColor = "#ffb300";

const ThumbnailRating_ = styled("div")`
    position: absolute;
    left: 5px;
    display: flex;
    padding: 2px 4px;
    border-radius: 6px;
    color: ${ratingColor};
    background-color: rgb(0 0 0 / 0.6);
    pointer-events: none;
`;
