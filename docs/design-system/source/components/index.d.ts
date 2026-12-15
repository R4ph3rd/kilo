// Kilo components. window.Kilo.<Name>
export type IconName = 'search'|'scan'|'scale'|'plus'|'minus'|'x'|'check'|'trash'|'printer'|'cash'|'card'|'pause'|'return'|'percent'|'alert'|'info'|'offline'|'cloud'|'sync'|'pin'|'sparkles'|'trend'|'clock'|'box'|'truck'|'tag'|'list'|'grid'|'chart'|'settings'|'chevron-right'|'chevron-down'|'arrow-left'|'delete'|'leaf'|'user'|'download'|'qr'|'lock';
export interface IconProps { name: IconName; size?: number; label?: string }
export declare function Icon(props: IconProps): JSX.Element;
export interface ButtonProps { variant?: 'primary'|'pay'|'secondary'|'ghost'|'danger'; size?: 'md'|'lg'|'xl'; icon?: IconName; block?: boolean; disabled?: boolean; onClick?: () => void; children: React.ReactNode }
export declare function Button(props: ButtonProps): JSX.Element;
export interface IconButtonProps { icon: IconName; label: string; variant?: 'ghost'|'secondary'|'primary'; disabled?: boolean; onClick?: () => void }
export declare function IconButton(props: IconButtonProps): JSX.Element;
export interface SegmentedControlProps { options: {value:string;label:string;icon?:IconName}[]; value?: string; defaultValue?: string; onChange?: (v:string)=>void; label: string; block?: boolean }
export declare function SegmentedControl(props: SegmentedControlProps): JSX.Element;
export interface ChipProps { selected?: boolean; defaultSelected?: boolean; count?: number; onChange?: (s:boolean)=>void; children: React.ReactNode }
export declare function Chip(props: ChipProps): JSX.Element;
export interface TextFieldProps { label: string; suffix?: string; hint?: string; error?: string; required?: boolean; [inputAttr: string]: any }
export declare function TextField(props: TextFieldProps): JSX.Element;
export interface SearchFieldProps { placeholder?: string; value?: string; onChange?: (e)=>void }
export declare function SearchField(props: SearchFieldProps): JSX.Element;
export interface SelectProps { label: string; options: string[]; hint?: string; value?: string; onChange?: (e)=>void }
export declare function Select(props: SelectProps): JSX.Element;
export interface QuantityStepperProps { value?: number; defaultValue?: number; min?: number; max?: number; onChange?: (n:number)=>void; label?: string }
export declare function QuantityStepper(props: QuantityStepperProps): JSX.Element;
export interface ToggleProps { label: string; checked?: boolean; defaultChecked?: boolean; onChange?: (v:boolean)=>void; disabled?: boolean }
export declare function Toggle(props: ToggleProps): JSX.Element;
export interface CheckboxProps { label: string; defaultChecked?: boolean; checked?: boolean; onChange?: (e)=>void }
export declare function Checkbox(props: CheckboxProps): JSX.Element;
export interface NumpadProps { value?: string; defaultValue?: string; onChange?: (v:string)=>void; unit?: string; label?: string; decimals?: number }
export declare function Numpad(props: NumpadProps): JSX.Element;
export interface BadgeProps { tone?: 'neutral'|'leaf'|'blush'|'lilac'|'citrus'|'amber'|'info'|'danger'; icon?: IconName; children: React.ReactNode }
export declare function Badge(props: BadgeProps): JSX.Element;
export interface ReasonTagProps { reason: 'top'|'new'|'expiring' }
export declare function ReasonTag(props: ReasonTagProps): JSX.Element;
export interface BannerProps { tone?: 'info'|'success'|'warning'|'danger'; title: string; children?: React.ReactNode; action?: React.ReactNode }
export declare function Banner(props: BannerProps): JSX.Element;
export interface ToastProps { children: React.ReactNode; actionLabel?: string; onAction?: ()=>void; icon?: IconName }
export declare function Toast(props: ToastProps): JSX.Element;
export interface DialogProps { title: string; children: React.ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; inline?: boolean; onConfirm?: ()=>void; onCancel?: ()=>void }
export declare function Dialog(props: DialogProps): JSX.Element;
export interface EmptyStateProps { icon?: IconName; title: string; children: React.ReactNode; action?: React.ReactNode }
export declare function EmptyState(props: EmptyStateProps): JSX.Element;
export interface SyncStatusProps { state?: 'synced'|'syncing'|'offline'; pending?: number }
export declare function SyncStatus(props: SyncStatusProps): JSX.Element;
export interface TopBarProps { title: string; store?: string; user?: string; sync?: 'synced'|'syncing'|'offline'; pending?: number; children?: React.ReactNode }
export declare function TopBar(props: TopBarProps): JSX.Element;
export interface SideNavProps { items?: {id:string;label:string;icon:IconName}[]; active?: string; badges?: Record<string,number>; onSelect?: (id:string)=>void }
export declare function SideNav(props: SideNavProps): JSX.Element;
export interface CategoryTabsProps { categories: string[]; active?: string; onSelect?: (c:string)=>void }
export declare function CategoryTabs(props: CategoryTabsProps): JSX.Element;
export interface StepIndicatorProps { steps: string[]; current?: number }
export declare function StepIndicator(props: StepIndicatorProps): JSX.Element;
export interface ProductTileProps { name: string; price: number; unit?: 'kg'|'pièce'|string; category?: 'bulk'|'produce'|'fruit'|'dry'; image?: string; reason?: 'top'|'new'|'expiring'; stock?: 'ok'|'low'|'out'; pinned?: boolean; selected?: boolean; onAdd?: ()=>void }
export declare function ProductTile(props: ProductTileProps): JSX.Element;
export interface TicketLineProps { name: string; detail: string; total: number; voided?: boolean; onRemove?: ()=>void }
export declare function TicketLine(props: TicketLineProps): JSX.Element;
export interface TicketPanelProps { number: string; lines?: TicketLineProps[]; discount?: number; onPay?: ()=>void; onHold?: ()=>void; onDiscount?: ()=>void; onRemove?: (i:number)=>void }
export declare function TicketPanel(props: TicketPanelProps): JSX.Element;
export interface ScaleReadoutProps { product: string; weight: string; tare?: string; pricePerKg: number; total: number; stable?: boolean; onAdd?: ()=>void }
export declare function ScaleReadout(props: ScaleReadoutProps): JSX.Element;
export interface TarePickerProps { containers: {id:string;label:string;tare:string}[]; value?: string; onChange?: (id:string)=>void }
export declare function TarePicker(props: TarePickerProps): JSX.Element;
export interface PaymentPanelProps { total: number; defaultMethod?: 'cash'|'card'; defaultReceived?: string; onValidate?: (m:'cash'|'card')=>void }
export declare function PaymentPanel(props: PaymentPanelProps): JSX.Element;
export interface DayCloseProps { date: string; sales: number; lines: [string,number][]; expected: number; counted: number; onClose?: ()=>void }
export declare function DayClose(props: DayCloseProps): JSX.Element;
export interface ScanFieldProps { state?: 'idle'|'matched'|'unknown'; code?: string; message?: string; onScan?: (code:string)=>void }
export declare function ScanField(props: ScanFieldProps): JSX.Element;
export interface ReceptionLineProps { product: string; packaging: string; match?: 'alias'|'gtin'|'off'|'new'; packs?: number; lot?: string; dlc?: string; origin?: string; price?: string; prefilled?: ('lot'|'dlc')[]; errors?: {lot?:string;dlc?:string}; onConfirm?: ()=>void }
export declare function ReceptionLine(props: ReceptionLineProps): JSX.Element;
export interface BinCardProps { code: string; product: string; lot: string; dlc: string; filledAt: string; remaining: number; capacity: number; onRefill?: ()=>void }
export declare function BinCard(props: BinCardProps): JSX.Element;
export interface DataTableProps { columns: {key:string;label:string;num?:boolean}[]; rows: Record<string,React.ReactNode>[]; caption?: string; onRow?: (row)=>void }
export declare function DataTable(props: DataTableProps): JSX.Element;
export interface DlcBadgeProps { days: number; date: string; threshold?: number }
export declare function DlcBadge(props: DlcBadgeProps): JSX.Element;
export interface LotTraceProps { lot: string; product: string; supplier: string; received: string; events: {type:'reception'|'fill'|'sale'|'loss';label:string;when:string;qty:string}[]; onExport?: ()=>void }
export declare function LotTrace(props: LotTraceProps): JSX.Element;
export interface StatCardProps { label: string; value: string; detail?: string; tone?: 'neutral'|'leaf'|'blush'|'lilac'|'amber' }
export declare function StatCard(props: StatCardProps): JSX.Element;
export interface PriceBreakdownProps { rows: [string,string][]; rounded: number; unit?: string; realMargin: string; targetMargin: string; floorPrice?: number }
export declare function PriceBreakdown(props: PriceBreakdownProps): JSX.Element;
export interface PriceReviewCardProps { product: string; cause: string; costChange: string; oldPrice: number; newPrice: number; unit?: string; onAccept?: ()=>void; onAdjust?: ()=>void; onIgnore?: ()=>void }
export declare function PriceReviewCard(props: PriceReviewCardProps): JSX.Element;
export interface ShelfLabelProps { name: string; origin: string; price: number; unit?: 'kg'|'pièce'; allergens: string; binCode?: string }
export declare function ShelfLabel(props: ShelfLabelProps): JSX.Element;
export interface WeighingLabelProps { name: string; weight: string; pricePerKg: number; total: number; dlc: string; lot: string; itemCode: string }
export declare function WeighingLabel(props: WeighingLabelProps): JSX.Element;
export interface RepackLabelProps { name: string; weight: string; price: number; pricePerKg: number; dlc: string; lot: string; ingredients: string; allergens: string }
export declare function RepackLabel(props: RepackLabelProps): JSX.Element;
export interface PrintQueueItemProps { product: string; type: string; reason: string; copies?: number; status?: 'pending'|'printed'|'error'; onPrint?: ()=>void }
export declare function PrintQueueItem(props: PrintQueueItemProps): JSX.Element;
export declare function eur(n: number): string;
