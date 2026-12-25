import { useLocalMetadata } from "@/services/local-ratings";
import {
    flagColors,
    maxRating,
    pick,
    reject,
    unflagged,
    type LocalFlag,
    type LocalMetadata,
} from "@/utils/local-ratings";
import { StarIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import OutlinedFlagRoundedIcon from "@mui/icons-material/OutlinedFlagRounded";
import { ButtonBase, Stack, styled } from "@mui/material";
import { t } from "i18next";

const stars = Array.from({ length: maxRating }, (_, i) => i + 1);

interface RatingStarProps {
    size: number;
    isFilled?: boolean;
    className?: string;
}

/** The same shape as the star of Ente's favorites. */
export const RatingStar: React.FC<RatingStarProps> = ({
    size,
    isFilled = true,
    className,
}) => (
    <HugeiconsIcon
        icon={StarIcon}
        size={size}
        fill={isFilled ? "currentColor" : "none"}
        className={className}
        aria-hidden
    />
);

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
                    opacity: star <= rating ? 1 : 0.6,
                    "&.Mui-focusVisible": { outline: "2px solid currentColor" },
                }}
            >
                <RatingStar size={size} isFilled={star <= rating} />
            </ButtonBase>
        ))}
    </Stack>
);

const flagButtons = [
    { flag: pick, label: "flag_pick", Icon: FlagRoundedIcon },
    { flag: unflagged, label: "flag_unflag", Icon: OutlinedFlagRoundedIcon },
    { flag: reject, label: "flag_reject", Icon: CancelRoundedIcon },
] as const;

interface FlagButtonsProps {
    /** Undefined if this is for files with different flags. */
    flag: LocalFlag | undefined;
    onChange: (flag: LocalFlag) => void;
    size?: number;
}

export const FlagButtons: React.FC<FlagButtonsProps> = ({
    flag: currentFlag,
    onChange,
    size = 22,
}) => (
    <Stack direction="row" role="group" aria-label={t("flag")}>
        {flagButtons.map(({ flag, label, Icon }) => (
            <ButtonBase
                key={flag}
                disableRipple
                title={t(label)}
                aria-label={t(label)}
                aria-pressed={flag == currentFlag}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onChange(flag)}
                sx={{
                    p: "3px",
                    borderRadius: "6px",
                    color:
                        flag && flag == currentFlag
                            ? flagColors[flag]
                            : "inherit",
                    "&.Mui-focusVisible": { outline: "2px solid currentColor" },
                }}
            >
                <Icon
                    sx={{
                        fontSize: size,
                        opacity: flag == currentFlag ? 1 : 0.35,
                    }}
                />
            </ButtonBase>
        ))}
    </Stack>
);

/** The flag and rating of a file in the grid, if it has either. */
export const ThumbnailRating: React.FC<{ fileID: number; raised: boolean }> = ({
    fileID,
    raised,
}) => {
    const { rating = 0, flag = unflagged } = useLocalMetadata(fileID) ?? {};
    if (!rating && !flag) return null;
    const label = [
        flag == pick && t("flag_picked"),
        flag == reject && t("flag_rejected"),
        rating && t("rating_stars", { count: rating }),
    ];
    return (
        <ThumbnailRating_
            role="img"
            aria-label={label.filter(Boolean).join(", ")}
            style={{ bottom: raised ? 28 : 5 }}
        >
            {flag == pick && (
                <FlagRoundedIcon
                    sx={{ fontSize: 13, color: flagColors[pick] }}
                />
            )}
            {flag == reject && (
                <CancelRoundedIcon
                    sx={{ fontSize: 13, color: flagColors[reject] }}
                />
            )}
            {stars.slice(0, rating).map((star) => (
                <RatingStar key={star} size={13} />
            ))}
        </ThumbnailRating_>
    );
};

export const ViewerRating: React.FC<{
    fileID: number;
    onChange: (change: Partial<LocalMetadata>) => void;
}> = ({ fileID, onChange }) => {
    const metadata = useLocalMetadata(fileID);
    if (!metadata) return null;
    return (
        <Stack direction="row" sx={{ gap: 1.5 }}>
            <FlagButtons
                flag={metadata.flag}
                onChange={(flag) => onChange({ flag })}
                size={24}
            />
            <RatingStars
                rating={metadata.rating}
                onChange={(rating) => onChange({ rating })}
                size={24}
            />
        </Stack>
    );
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
