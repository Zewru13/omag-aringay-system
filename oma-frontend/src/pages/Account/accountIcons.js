import { Activity, AlertTriangle, CalendarDays, CircleHelp, ClipboardCheck, FileText, Fish, HandHeart, HandHelping, Home, LandPlot, Menu, Package, Scale, ShoppingBasket, Sprout, TrendingUp, User, UserCog, Users, Waves } from 'lucide-react'

// The icon of a menu entry, by the name accountNav.js gives it. The phone tab bar, the sidebar and the More page all draw from here.
export const ACCOUNT_ICONS = {
  home: Home, crop: Sprout, cycle: Waves, members: Users, assistance: HandHeart, disaster: AlertTriangle, equipment: Package, more: Menu,
  parcel: LandPlot, monitor: Activity, forecast: TrendingUp, reports: FileText, borrow: HandHelping, officers: UserCog, profile: User, help: CircleHelp,
  fish: Fish, harvest: ShoppingBasket, calendar: CalendarDays, compare: Scale, activity: ClipboardCheck,
}

export const accountIcon = (name) => ACCOUNT_ICONS[name] || Home
