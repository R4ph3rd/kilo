// Public API of @kilo/design-system. Keep in sync with docs/design-system/INDEX.md (index.test.ts enforces it).

export { Icon } from './components/Icon/Icon';
export type { IconName, IconProps } from './components/Icon/Icon';
export { Button } from './components/Button/Button';
export type { ButtonProps } from './components/Button/Button';
export { IconButton } from './components/IconButton/IconButton';
export type { IconButtonProps } from './components/IconButton/IconButton';
export { SegmentedControl } from './components/SegmentedControl/SegmentedControl';
export type {
  SegmentedOption,
  SegmentedControlProps,
} from './components/SegmentedControl/SegmentedControl';
export { Chip } from './components/Chip/Chip';
export type { ChipProps } from './components/Chip/Chip';
export { TextField } from './components/TextField/TextField';
export type { TextFieldProps } from './components/TextField/TextField';
export { SearchField } from './components/SearchField/SearchField';
export type { SearchFieldProps } from './components/SearchField/SearchField';
export { TextArea } from './components/TextArea/TextArea';
export type { TextAreaProps } from './components/TextArea/TextArea';
export { FileField } from './components/FileField/FileField';
export type { FileFieldProps } from './components/FileField/FileField';
export { DateTimeField } from './components/DateTimeField/DateTimeField';
export type { DateTimeFieldProps } from './components/DateTimeField/DateTimeField';
export { Select } from './components/Select/Select';
export type { SelectProps, SelectOption } from './components/Select/Select';
export { QuantityStepper } from './components/QuantityStepper/QuantityStepper';
export type { QuantityStepperProps } from './components/QuantityStepper/QuantityStepper';
export { Toggle } from './components/Toggle/Toggle';
export type { ToggleProps } from './components/Toggle/Toggle';
export { Checkbox } from './components/Checkbox/Checkbox';
export type { CheckboxProps } from './components/Checkbox/Checkbox';
export { Numpad } from './components/Numpad/Numpad';
export type { NumpadProps } from './components/Numpad/Numpad';
export { Badge } from './components/Badge/Badge';
export type { Tone, BadgeProps } from './components/Badge/Badge';
export { ReasonTag } from './components/ReasonTag/ReasonTag';
export type { Reason, ReasonTagProps } from './components/ReasonTag/ReasonTag';
export { AuditCheckRow } from './components/AuditCheckRow/AuditCheckRow';
export type {
  AuditCheckRowProps,
  AuditCheckStatus,
} from './components/AuditCheckRow/AuditCheckRow';
export { AuditList } from './components/AuditCheckRow/AuditList';
export type { AuditListProps } from './components/AuditCheckRow/AuditList';
export { Banner } from './components/Banner/Banner';
export type { BannerTone, BannerProps } from './components/Banner/Banner';
export { ProvisionalNotice } from './components/ProvisionalNotice/ProvisionalNotice';
export type { ProvisionalNoticeProps } from './components/ProvisionalNotice/ProvisionalNotice';
export { ActionFeedback } from './components/ActionFeedback/ActionFeedback';
export type { ActionFeedbackProps } from './components/ActionFeedback/ActionFeedback';
export { QrCode } from './components/QrCode/QrCode';
export type { QrCodeProps } from './components/QrCode/QrCode';
export { CameraPreview } from './components/CameraPreview/CameraPreview';
export type {
  CameraPreviewProps,
  CameraPreviewState,
} from './components/CameraPreview/CameraPreview';
export { Toast } from './components/Toast/Toast';
export type { ToastProps } from './components/Toast/Toast';
export { ProgressBar } from './components/ProgressBar/ProgressBar';
export type { ProgressBarProps } from './components/ProgressBar/ProgressBar';
export { Dialog } from './components/Dialog/Dialog';
export type { DialogProps, DialogOrigin } from './components/Dialog/Dialog';
export { Tabs } from './components/Tabs/Tabs';
export type { TabsProps, TabItem } from './components/Tabs/Tabs';
export { EmptyState } from './components/EmptyState/EmptyState';
export type { EmptyStateProps } from './components/EmptyState/EmptyState';
export { SyncStatus } from './components/SyncStatus/SyncStatus';
export type { SyncState, SyncStatusProps } from './components/SyncStatus/SyncStatus';
export { TopBar } from './components/TopBar/TopBar';
export type { TopBarProps } from './components/TopBar/TopBar';
export { SideNav } from './components/SideNav/SideNav';
export type { SideNavItem, SideNavProps } from './components/SideNav/SideNav';
export { CategoryTabs } from './components/CategoryTabs/CategoryTabs';
export type { CategoryTabsProps } from './components/CategoryTabs/CategoryTabs';
export { StepIndicator } from './components/StepIndicator/StepIndicator';
export type { StepIndicatorProps } from './components/StepIndicator/StepIndicator';
export { ProductTile } from './components/ProductTile/ProductTile';
export type {
  ProductCategory,
  StockLevel,
  ProductTileProps,
} from './components/ProductTile/ProductTile';
export { TicketLine } from './components/TicketLine/TicketLine';
export type {
  TicketLineActions,
  TicketLineLabels,
  TicketLineProps,
} from './components/TicketLine/TicketLine';
export { TicketPanel } from './components/TicketPanel/TicketPanel';
export type { TicketPanelLine, TicketPanelProps } from './components/TicketPanel/TicketPanel';
export { ScaleReadout } from './components/ScaleReadout/ScaleReadout';
export { formatGrams } from './components/ScaleReadout/ScaleReadout';
export type { ScaleReadoutProps, ScaleState } from './components/ScaleReadout/ScaleReadout';
export {
  TarePicker,
  TARE_NONE,
  TARE_BAG_KRAFT,
  TARE_BAG_PLASTIC,
} from './components/TarePicker/TarePicker';
export type {
  TareBags,
  TareContainer,
  TarePickerLabels,
  TarePickerProps,
  TypedTare,
} from './components/TarePicker/TarePicker';
export { PaymentPanel } from './components/PaymentPanel/PaymentPanel';
export type { PaymentMethod, PaymentPanelProps } from './components/PaymentPanel/PaymentPanel';
export { DayClose, DEFAULT_DAY_CLOSE_LABELS } from './components/DayClose/DayClose';
export type { DayCloseLabels, DayCloseProps, DayCloseVatRow } from './components/DayClose/DayClose';
export { DiscountDialog } from './components/DiscountDialog/DiscountDialog';
export type {
  DiscountMode,
  DiscountPreset,
  DiscountDialogProps,
} from './components/DiscountDialog/DiscountDialog';
export { HeldTicketList } from './components/HeldTicketList/HeldTicketList';
export type { HeldTicket, HeldTicketListProps } from './components/HeldTicketList/HeldTicketList';
export { RefundSelector } from './components/RefundSelector/RefundSelector';
export type {
  RefundLine,
  RefundQuantities,
  RefundSelectorProps,
  RefundMethod,
} from './components/RefundSelector/RefundSelector';
export { ScanField } from './components/ScanField/ScanField';
export type { ScanState, ScanFieldProps, ScanFieldLabels } from './components/ScanField/ScanField';
export { ReceptionLine } from './components/ReceptionLine/ReceptionLine';
export type {
  ReceptionMatch,
  ReceptionLineProps,
  ReceptionLineValues,
  ReceptionLineLabels,
  ReceptionLineErrors,
} from './components/ReceptionLine/ReceptionLine';
export { BinCard } from './components/BinCard/BinCard';
export type { BinCardProps, BinCardLabels } from './components/BinCard/BinCard';
export { DataTable } from './components/DataTable/DataTable';
export type {
  DataTableColumn,
  DataTableRow,
  DataTableProps,
  DataTableSort,
  DataTableReorderEvent,
} from './components/DataTable/DataTable';
export { DlcBadge } from './components/DlcBadge/DlcBadge';
export type { DlcBadgeProps } from './components/DlcBadge/DlcBadge';
export { LotTrace } from './components/LotTrace/LotTrace';
export type { LotEventType, LotTraceEvent, LotTraceProps } from './components/LotTrace/LotTrace';
export { KeyValueList } from './components/KeyValueList/KeyValueList';
export type { KeyValueItem, KeyValueListProps } from './components/KeyValueList/KeyValueList';
export { StatCard } from './components/StatCard/StatCard';
export type { StatCardProps } from './components/StatCard/StatCard';
export { PriceBreakdown } from './components/PriceBreakdown/PriceBreakdown';
export type { PriceBreakdownProps } from './components/PriceBreakdown/PriceBreakdown';
export { PriceReviewCard } from './components/PriceReviewCard/PriceReviewCard';
export type { PriceReviewCardProps } from './components/PriceReviewCard/PriceReviewCard';
export { ShelfLabel } from './components/ShelfLabel/ShelfLabel';
export type { ShelfLabelProps } from './components/ShelfLabel/ShelfLabel';
export { WeighingLabel } from './components/WeighingLabel/WeighingLabel';
export type { WeighingLabelProps } from './components/WeighingLabel/WeighingLabel';
export { RepackLabel } from './components/RepackLabel/RepackLabel';
export type { RepackLabelProps } from './components/RepackLabel/RepackLabel';
export { PrintQueueItem } from './components/PrintQueueItem/PrintQueueItem';
export type { PrintStatus, PrintQueueItemProps } from './components/PrintQueueItem/PrintQueueItem';

// App layout primitives
export { Stack } from './components/Stack/Stack';
export type { StackProps } from './components/Stack/Stack';
export { Inline } from './components/Inline/Inline';
export type { InlineProps } from './components/Inline/Inline';
export { Grid } from './components/Grid/Grid';
export type { GridProps } from './components/Grid/Grid';
export { Panel } from './components/Panel/Panel';
export type { PanelProps } from './components/Panel/Panel';
export { PageLayout } from './components/PageLayout/PageLayout';
export type { PageLayoutProps } from './components/PageLayout/PageLayout';

// Storefront (K-DSY-024)
export { Show } from './components/Show/Show';
export type { Breakpoint, ShowProps } from './components/Show/Show';
export { Container } from './components/Container/Container';
export type { ContainerProps } from './components/Container/Container';
export { ProductDetail } from './components/ProductDetail/ProductDetail';
export type { ProductDetailProps } from './components/ProductDetail/ProductDetail';
export { Text } from './components/Text/Text';
export type { TextProps } from './components/Text/Text';
export { CategoryTile } from './components/CategoryTile/CategoryTile';
export type { CategoryTileProps } from './components/CategoryTile/CategoryTile';
export { SidebarLayout } from './components/SidebarLayout/SidebarLayout';
export type { SidebarLayoutProps } from './components/SidebarLayout/SidebarLayout';
export {
  CategoryIllustration,
  storeCategories,
} from './components/CategoryIllustration/CategoryIllustration';
export type {
  StoreCategory,
  CategoryIllustrationProps,
} from './components/CategoryIllustration/CategoryIllustration';
export { ProductImage } from './components/ProductImage/ProductImage';
export type { ProductImageProps } from './components/ProductImage/ProductImage';
export { PriceTag } from './components/PriceTag/PriceTag';
export type { PriceTagProps } from './components/PriceTag/PriceTag';
export { ProductCard } from './components/ProductCard/ProductCard';
export type {
  Availability,
  WeightOption,
  ProductCardLabels,
  ProductCardProps,
} from './components/ProductCard/ProductCard';
export { OfferCard } from './components/OfferCard/OfferCard';
export type { OfferCardProps } from './components/OfferCard/OfferCard';
// Storefront landing (K-DSY-030)
export { BrandHero } from './components/BrandHero/BrandHero';
export type { BrandHeroProps } from './components/BrandHero/BrandHero';
export { PlateCluster } from './components/PlateCluster/PlateCluster';
export type { Plate, PlateClusterProps } from './components/PlateCluster/PlateCluster';
export { TickerBand } from './components/TickerBand/TickerBand';
export type { TickerBandProps } from './components/TickerBand/TickerBand';
export { StoryBlock } from './components/StoryBlock/StoryBlock';
export type { StoryBlockProps, StoryStat } from './components/StoryBlock/StoryBlock';
export { SectionIntro } from './components/SectionIntro/SectionIntro';
export type { SectionIntroProps } from './components/SectionIntro/SectionIntro';
export { HeroBanner } from './components/HeroBanner/HeroBanner';
export type {
  HeroSlide,
  HeroBannerLabels,
  HeroBannerProps,
} from './components/HeroBanner/HeroBanner';
export { CategoryNav } from './components/CategoryNav/CategoryNav';
export type { CategoryNavItem, CategoryNavProps } from './components/CategoryNav/CategoryNav';
export { StoreHeader } from './components/StoreHeader/StoreHeader';
export type {
  StoreHeaderLabels,
  StoreHeaderProps,
  StoreLogo,
} from './components/StoreHeader/StoreHeader';
export { CartDrawer } from './components/CartDrawer/CartDrawer';
export type { CartDrawerProps } from './components/CartDrawer/CartDrawer';
export { CartLine } from './components/CartLine/CartLine';
export type { CartLineLabels, CartLineProps } from './components/CartLine/CartLine';
export { CartSummary } from './components/CartSummary/CartSummary';
export type { CartSummaryLabels, CartSummaryProps } from './components/CartSummary/CartSummary';
export { StoreFooter } from './components/StoreFooter/StoreFooter';
export type {
  OpeningHours,
  StoreFooterLabels,
  StoreFooterProps,
} from './components/StoreFooter/StoreFooter';

// AI images and site customisation (K-DSY-038)
export { SecretField } from './components/SecretField/SecretField';
export type { SecretFieldLabels, SecretFieldProps } from './components/SecretField/SecretField';
export { GuideSteps } from './components/GuideSteps/GuideSteps';
export type { GuideStep, GuideStepsProps } from './components/GuideSteps/GuideSteps';
export { PromptBlock } from './components/PromptBlock/PromptBlock';
export type { PromptBlockLabels, PromptBlockProps } from './components/PromptBlock/PromptBlock';

// First-run wizard and device joining (K-DSY-044)
export { ChoiceCardGroup } from './components/ChoiceCardGroup/ChoiceCardGroup';
export type {
  ChoiceCardOption,
  ChoiceCardGroupProps,
} from './components/ChoiceCardGroup/ChoiceCardGroup';
export { JoinCode } from './components/JoinCode/JoinCode';
export type { JoinCodeLabels, JoinCodeProps } from './components/JoinCode/JoinCode';
export { ReadyState } from './components/ReadyState/ReadyState';
export type { ReadyStateProps } from './components/ReadyState/ReadyState';

export {
  eur,
  eurPrecise,
  MICROS_PER_EUR,
  MICROS_PER_CENT,
  microsToCents,
  centsToMicros,
  parseCents,
  centsToInput,
  clampInput,
} from './components/eur/eur';

export { DEFAULT_NAV } from './components/SideNav/SideNav';
export type { SpaceStep } from './internal/space';
export type { CommonProps } from './internal/cx';
export { iconNames } from './components/Icon/icons';
export * from './tokens/tokens';

export * from './theme';
