import React from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Eye,
  EyeOff,
  Flame,
  Grid,
  Home,
  Info,
  LayoutDashboard,
  Layers,
  Lock,
  Mail,
  MapPin,
  Maximize2,
  Minimize2,
  Phone,
  Play,
  Radio,
  RefreshCw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  Sliders,
  Square,
  TrendingDown,
  TrendingUp,
  User,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  Zap,
} from "lucide-react";

type IconComponentType = React.ComponentType<{
  size?: number | string;
  className?: string;
  color?: string;
  style?: React.CSSProperties;
}>;

const ICON_MAP: Record<string, IconComponentType> = {
  activity: Activity,
  alert_circle: AlertCircle,
  alert_triangle: AlertTriangle,
  bell: Bell,
  bell_off: BellOff,
  check: Check,
  check_circle: CheckCircle,
  check_circle2: CheckCircle2,
  chevron_down: ChevronDown,
  chevron_left: ChevronLeft,
  chevron_right: ChevronRight,
  chevron_up: ChevronUp,
  clock: Clock,
  download: Download,
  eye: Eye,
  eye_off: EyeOff,
  flame: Flame,
  grid: Grid,
  home: Home,
  info: Info,
  dashboard: LayoutDashboard,
  layers: Layers,
  lock: Lock,
  mail: Mail,
  email: Mail,
  phone: Phone,
  map_pin: MapPin,
  maximize: Maximize2,
  minimize: Minimize2,
  play: Play,
  radio: Radio,
  refresh: RefreshCw,
  search: Search,
  server: Server,
  settings: Settings,
  shield: Shield,
  shield_alert: ShieldAlert,
  sliders: Sliders,
  square: Square,
  trending_down: TrendingDown,
  trending_up: TrendingUp,
  user: User,
  user_plus: UserPlus,
  users: Users,
  video: Video,
  camera: Video,
  volume: Volume2,
  volume_2: Volume2,
  volume_x: VolumeX,
  wifi: Wifi,
  wifi_off: WifiOff,
  x: X,
  close: X,
  zap: Zap,
};

export interface CustomIconProps {
  name: string;
  /** Icon width and height in pixels or CSS units */
  size?: number | string;
  /** Optional CSS classes appended to the SVG icon */
  className?: string;
  /** Optional stroke or fill color override */
  color?: string;
  /** Optional inline CSS properties */
  style?: React.CSSProperties;
}

export function CustomIcon({
  name,
  size = 20,
  className = "",
  color,
  style,
}: CustomIconProps) {
  const normalized = name.toLowerCase().replace(/-/g, "_").trim();
  const IconComponent = ICON_MAP[normalized] || Activity;

  return (
    <IconComponent
      size={size}
      className={`inline-block shrink-0 ${className}`}
      color={color}
      style={style}
    />
  );
}
