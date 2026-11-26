// Lucide icons (ISC licence), rendered to inline SVG strings. Only the icons
// imported here end up in the bundle.
import {
  ShieldCheck, ShieldAlert, Shield, ScanSearch, Link2, Languages, CalendarClock, CalendarPlus, Bell, BellRing,
  Sun, Moon, Monitor, Download, Camera, ImagePlus, Mic, Volume2, Square, Copy, Check, X, ArrowRightLeft,
  ArrowUpRight, Send, MessageCircle, MessageSquare, Mail, Share2, Sparkles, Cpu, Cloud, Lock, Eye,
  TriangleAlert, OctagonAlert, CircleCheck, Info, Clock, Trash2, Flag, Users, QrCode, ChevronDown,
  Maximize2, History, LoaderCircle, ListChecks, Plane, Globe, Zap, Fingerprint, ScrollText, CornerDownLeft,
  Minimize2, Radar, Keyboard, WifiOff, Wifi, Settings, MessagesSquare, Accessibility, ArrowRight,
} from "lucide";

const ICONS = {
  "shield-check": ShieldCheck, "shield-alert": ShieldAlert, shield: Shield, scan: ScanSearch, link: Link2,
  languages: Languages, "calendar-clock": CalendarClock, "calendar-plus": CalendarPlus, bell: Bell, "bell-ring": BellRing,
  sun: Sun, moon: Moon, monitor: Monitor, download: Download, camera: Camera, "image-plus": ImagePlus, mic: Mic,
  volume: Volume2, stop: Square, copy: Copy, check: Check, x: X, swap: ArrowRightLeft, external: ArrowUpRight,
  send: Send, whatsapp: MessageCircle, sms: MessageSquare, mail: Mail, share: Share2, sparkles: Sparkles, cpu: Cpu,
  cloud: Cloud, lock: Lock, eye: Eye, warning: TriangleAlert, danger: OctagonAlert, success: CircleCheck, info: Info,
  clock: Clock, trash: Trash2, flag: Flag, users: Users, qr: QrCode, "chevron-down": ChevronDown, maximize: Maximize2,
  minimize: Minimize2, history: History, loader: LoaderCircle, list: ListChecks, plane: Plane, globe: Globe, zap: Zap,
  fingerprint: Fingerprint, scroll: ScrollText, enter: CornerDownLeft, radar: Radar, keyboard: Keyboard,
  "wifi-off": WifiOff, wifi: Wifi, settings: Settings, chat: MessagesSquare, a11y: Accessibility, "arrow-right": ArrowRight,
};

const attrs = (o) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(" ");

/** icon("shield-check", "size-4") -> inline <svg> string */
export function icon(name, cls = "") {
  const node = ICONS[name];
  if (!node) return "";
  const [, , children] = node;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon ${cls}" aria-hidden="true">${children.map(([tag, a]) => `<${tag} ${attrs(a)}/>`).join("")}</svg>`;
}
