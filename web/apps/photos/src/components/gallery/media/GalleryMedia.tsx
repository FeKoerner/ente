import { CollectionSelector } from "@/components/CollectionSelector";
import type { FileListHeaderOrFooter } from "@/components/FileList";
import { FileListWithViewer } from "@/components/FileListWithViewer";
import { FixCreationTime } from "@/components/FixCreationTime";
import { SelectedFileOptions } from "@/components/SelectedFileOptions";
import { RatingBar } from "@/components/ratings/RatingBar";
import {
    localRatingsSnapshot,
    updateLocalMetadata,
    useLocalRatingsSnapshot,
} from "@/services/local-ratings";
import { getSelectedFiles } from "@/utils/file";
import { externalLink } from "@/utils/link";
import {
    filterAndSortFiles,
    noLocalFilters,
    type LocalMetadata,
    type LocalMetadataByID,
} from "@/utils/local-ratings";
import { Box, Typography } from "@mui/material";
import { SingleInputDialog } from "ente-base/components/SingleInputDialog";
import log from "ente-base/log";
import { ItemVisibility } from "ente-media/file-metadata";
import { AssignPersonDialog } from "ente-new/photos/components/AssignPersonDialog";
import { EditLocationDialog } from "ente-new/photos/components/EditLocationDialog";
import { usePhotosAppContext } from "ente-new/photos/types/context";
import { t } from "i18next";
import type { GalleryMediaSource } from "../sections/types";
import { useCollectionOperations } from "./use-collection-operations";
import { useFileContextActions } from "./use-file-context-actions";
import { useGallerySelection } from "./use-gallery-selection";
import { useSelectedFileOperations } from "./use-selected-file-operations";
import { useSelectionShortcuts } from "./use-selection-shortcuts";

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { Trans } from "react-i18next";

import type { GallerySectionProps } from "../sections/types";
type GalleryMediaProps = Pick<
    GallerySectionProps,
    "library" | "operations" | "navigation"
> & {
    source: GalleryMediaSource;
    header?: FileListHeaderOrFooter;
    enableDateScrubber?: boolean;
    onAddPhotos?: () => void;
    suppressEmptyState?: boolean;
    children?: (hasSelection: boolean) => ReactNode;
};

export const GalleryMedia = (props: GalleryMediaProps) => {
    const { source, navigation } = props;
    const scope = JSON.stringify([
        source.mode,
        source.modePlus,
        source.activeCollectionID,
        source.activePersonID,
        navigation.overlay?.suggestion?.type,
        navigation.overlay?.suggestion?.label,
        navigation.overlay?.searchRevision,
    ]);
    return <GalleryMediaContent key={scope} {...props} />;
};

const GalleryMediaContent = ({
    library,
    operations,
    navigation,
    source: unratedSource,
    header,
    enableDateScrubber,
    onAddPhotos,
    suppressEmptyState,
    children,
}: GalleryMediaProps) => {
    const { showNotification } = usePhotosAppContext();
    const localRatings = useLocalRatingsSnapshot();
    const showRatings = localRatings.isReady && localRatings.isVisible;
    const localFilters = showRatings ? localRatings.filters : noLocalFilters;
    const ratingSort = showRatings ? localRatings.sort : undefined;
    // Rating, flagging or favoriting files in the viewer must not reorder or
    // remove them under it.
    const [viewerState, setViewerState] = useState<{
        metadata: LocalMetadataByID;
        favoriteFileIDs: ReadonlySet<number>;
    }>();
    const { metadata: localMetadata, favoriteFileIDs } = viewerState ?? {
        metadata: localRatings.metadata,
        favoriteFileIDs: library.favoriteFileIDs,
    };
    const files = useMemo(
        () =>
            filterAndSortFiles(
                unratedSource.files,
                localMetadata,
                favoriteFileIDs,
                localFilters,
                ratingSort,
            ),
        [
            unratedSource.files,
            localMetadata,
            favoriteFileIDs,
            localFilters,
            ratingSort,
        ],
    );
    // Everything below, including selection, sees only the matching files.
    const source = {
        ...unratedSource,
        files,
        disableGrouping: unratedSource.disableGrouping || !!ratingSort,
    };
    const hasNoRatingMatches = !files.length && unratedSource.files.length > 0;
    const { selected, setSelected, clearSelection } = useGallerySelection(
        source.files,
        library.user?.id,
    );
    const [isContextMenuOpen, setIsContextMenuOpen] = useState(false);
    const [isFileViewerOpen, setIsFileViewerOpen] = useState(false);
    const viewerOpen = useRef(false);
    // Read through a ref to keep onSetOpenFileViewer stable. The viewer closes
    // if it changes.
    const latestFavoriteFileIDs = useRef(library.favoriteFileIDs);
    useEffect(() => {
        latestFavoriteFileIDs.current = library.favoriteFileIDs;
    }, [library.favoriteFileIDs]);
    const onSetOpenFileViewer = useCallback((open: boolean) => {
        viewerOpen.current = open;
        setViewerState(
            open
                ? {
                      metadata: localRatingsSnapshot().metadata,
                      favoriteFileIDs: latestFavoriteFileIDs.current,
                  }
                : undefined,
        );
        setIsFileViewerOpen(open);
    }, []);
    useEffect(
        () => () => {
            if (viewerOpen.current && document.fullscreenElement)
                void document.exitFullscreen();
        },
        [],
    );
    const collectionActions = useCollectionOperations({
        state: library,
        selected,
        filteredFiles: source.files,
        barMode: source.mode ?? "albums",
        clearSelection,
        remotePull: operations.onRemotePull,
    });
    const fileActions = useSelectedFileOperations({
        state: library,
        dispatch: operations.dispatch,
        peopleState: operations.peopleState,
        selected,
        filteredFiles: source.files,
        quickLinkVisibility:
            source.mode === "hidden-albums"
                ? ItemVisibility.hidden
                : ItemVisibility.visible,
        clearSelection,
        onAddSaveGroup: operations.onAddSaveGroup,
        remotePull: operations.onRemotePull,
        mutations: operations.mutations,
    });
    const isSearch = source.modePlus === "search";
    const onContextMenuAction = useFileContextActions({
        collectionOperations: collectionActions,
        selectedOperations: fileActions,
        activeCollection: isSearch ? undefined : source.activeCollection,
        activeCollectionSummary: isSearch
            ? undefined
            : source.activeCollectionSummary,
        barMode: source.mode ?? "albums",
    });
    const handleSetRating = useCallback(
        (fileIDs: number[], change: Partial<LocalMetadata>) =>
            void updateLocalMetadata(fileIDs, change).catch((e: unknown) => {
                log.error("Failed to save local rating or flag", e);
                showNotification({
                    color: "critical",
                    title: t("local_rating_save_failed"),
                });
            }),
        [showNotification],
    );
    const handleRateSelected = (change: Partial<LocalMetadata>) =>
        handleSetRating(
            getSelectedFiles(selected, files).map(({ id }) => id),
            change,
        );
    const selectAll = useSelectionShortcuts({
        source,
        userID: library.user?.id,
        setSelected,
        clearSelection,
        onRate: showRatings ? handleRateSelected : undefined,
        disabled: operations.selectionDisabled || isFileViewerOpen,
    });
    const showSelectionBar =
        selected.count > 0 &&
        !fileActions.suppressContextSelectionBar &&
        !(isContextMenuOpen && selected.count === 1);
    const fileCollectionIDs = useMemo(
        () =>
            library.collectionFiles.reduce((result, file) => {
                const collectionIDs = result.get(file.id);
                if (collectionIDs) {
                    if (!collectionIDs.includes(file.collectionID)) {
                        collectionIDs.push(file.collectionID);
                    }
                } else {
                    result.set(file.id, [file.collectionID]);
                }
                return result;
            }, new Map<number, number[]>()),
        [library.collectionFiles],
    );

    const showAppDownloadFooter =
        library.collectionFiles.length < 30 &&
        navigation.overlay?.section !== "search";
    const footer = useMemo(
        () => (showAppDownloadFooter ? createAppDownloadFooter() : undefined),
        [showAppDownloadFooter],
    );
    return (
        <>
            {showSelectionBar && (
                <Box
                    role="toolbar"
                    aria-label={t("selected_count", {
                        selected: selected.count,
                    })}
                    sx={{
                        flexShrink: 0,
                        display: "flex",
                        mx: { xs: 1, md: 2 },
                        pb: 1.5,
                        mb: 1.5,
                        borderBottom: 1,
                        borderColor: "divider",
                    }}
                >
                    <SelectedFileOptions
                        barMode={source.mode}
                        isInSearchMode={isSearch}
                        collection={
                            isSearch ? undefined : source.activeCollection
                        }
                        collectionSummary={
                            isSearch
                                ? undefined
                                : source.activeCollectionSummary
                        }
                        selectedFileCount={selected.count}
                        selectedOwnFileCount={selected.ownCount}
                        selectedFavoriteCount={
                            fileActions.selectedFavoriteCount
                        }
                        onClearSelection={clearSelection}
                        onDelete={() => fileActions.handleDeleteFiles()}
                        onRemoveFilesFromCollection={
                            collectionActions.handleRemoveFilesFromCollection
                        }
                        onOpenCollectionSelector={
                            collectionActions.handleOpenCollectionSelector
                        }
                        createOnCreateForCollectionOp={
                            collectionActions.createOnCreateForCollectionOp
                        }
                        createOnSelectForCollectionOp={
                            collectionActions.createOnSelectForCollectionOp
                        }
                        createFileOpHandler={fileActions.createFileOpHandler}
                        onShowAssignPersonDialog={
                            fileActions.showAddPersonAction
                                ? fileActions.showContextMenuAssignPerson
                                : undefined
                        }
                        onEditLocation={fileActions.showEditLocation}
                        onSelectAll={selectAll}
                        isAllSelected={
                            source.files.length > 0 &&
                            selected.count === source.files.length
                        }
                    />
                </Box>
            )}
            {children?.(selected.count > 0)}
            {showRatings && unratedSource.files.length > 0 && (
                <RatingBar
                    shownCount={files.length}
                    totalCount={unratedSource.files.length}
                    onSelectFiltered={selectAll}
                />
            )}
            {hasNoRatingMatches && (
                <Typography
                    role="status"
                    sx={{ textAlign: "center", color: "text.muted", py: 1.5 }}
                >
                    {t("no_rating_matches")}
                </Typography>
            )}
            <FileListWithViewer
                {...operations}
                {...source}
                selected={selected}
                setSelected={setSelected}
                onSetRating={showRatings ? handleSetRating : undefined}
                onContextMenuAction={onContextMenuAction}
                onContextMenuOpenChange={setIsContextMenuOpen}
                suppressSelectionUI={fileActions.suppressContextSelectionBar}
                showAddPersonAction={fileActions.showAddPersonAction}
                onSetOpenFileViewer={onSetOpenFileViewer}
                onAddFileToCollection={
                    collectionActions.handleAddSingleFileToCollection
                }
                user={library.user}
                header={header}
                enableDateScrubber={enableDateScrubber && !ratingSort}
                onAddPhotos={onAddPhotos}
                suppressEmptyState={suppressEmptyState || hasNoRatingMatches}
                footer={footer}
                enableDownload
                enableSelect
                isInIncomingSharedCollection={source.activeCollectionSummary?.attributes.has(
                    "sharedIncoming",
                )}
                isInHiddenSection={source.mode == "hidden-albums"}
                showEditLocationAction={selected.ownCount > 0}
                favoriteFileIDs={library.favoriteFileIDs}
                collectionNameByID={library.collectionNameByID}
                fileNormalCollectionIDs={library.fileNormalCollectionIDs}
                fileCollectionIDs={fileCollectionIDs}
                hiddenCollectionIDs={library.hiddenCollectionIDs}
                pendingFavoriteUpdates={library.pendingFavoriteUpdates}
                pendingVisibilityUpdates={library.pendingVisibilityUpdates}
                collectionSummaries={library.normalCollectionSummaries}
                emailByUserID={library.emailByUserID}
            />
            <CollectionSelector
                {...collectionActions.collectionSelectorProps}
            />
            <SingleInputDialog {...collectionActions.albumNameInputProps} />
            <FixCreationTime {...fileActions.fixCreationTimeProps} />
            <AssignPersonDialog {...fileActions.assignPersonDialogProps} />
            <EditLocationDialog {...fileActions.editLocationDialogProps} />
        </>
    );
};
const createAppDownloadFooter = (): FileListHeaderOrFooter => ({
    component: (
        <Typography
            variant="small"
            sx={{
                alignSelf: "flex-end",
                marginInline: "auto",
                marginBlock: 0.75,
                textAlign: "center",
                color: "text.faint",
            }}
        >
            <Trans
                i18nKey="install_mobile_app"
                components={{
                    a: externalLink(
                        "https://play.google.com/store/apps/details?id=io.ente.photos",
                    ),
                    b: externalLink(
                        "https://apps.apple.com/in/app/ente-photos/id1542026904",
                    ),
                }}
            />
        </Typography>
    ),
    height: 90,
});
