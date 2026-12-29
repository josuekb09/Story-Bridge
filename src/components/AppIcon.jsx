// The one icon set (lucide). Icons sit beside words or in a button that has a name, so they stay silent.
import { ArrowLeft, Bell, Bookmark, Camera, Check, ChevronDown, CirclePlus, CloudOff, Compass, Ellipsis, ExternalLink, FingerprintPattern, Flag, Globe, HandHeart, Handshake, Headphones, Heart, House, Images, Landmark, Languages, Lightbulb, LogOut, Mail, MessageCircle, PenLine, Search, Send, Settings, Share2, ShieldCheck, SmilePlus, User, X } from 'lucide-react';

const ICONS = { home: House, discover: Compass, cultures: Globe, collections: Landmark, write: PenLine, bell: Bell, mail: Mail, bookmark: Bookmark, profile: User, search: Search, like: Heart, react: SmilePlus, thanks: HandHeart, learned: Lightbulb, my_culture: Handshake, comment: MessageCircle, share: Share2, flag: Flag, more: Ellipsis, languages: Languages, audio: Headphones, back: ArrowLeft, close: X, check: Check, down: ChevronDown, add: CirclePlus, offline: CloudOff, camera: Camera, proof: FingerprintPattern, images: Images, external: ExternalLink, signOut: LogOut, settings: Settings, send: Send, admin: ShieldCheck };

export default function AppIcon({ name, className = '' }) {
  const Icon = ICONS[name];
  return Icon ? <Icon className={`app-icon ${className}`.trim()} strokeWidth={1.8} aria-hidden="true" focusable="false"/> : null;
}
