import { useEffect, useState } from "react";
import { menuFor } from '../../utils/sectorAccess.js'
import { staffGroups } from '../../utils/staffMenu.js'
import { Activity, AlertTriangle, BarChart2, Building2, ChevronDown, ClipboardList, FileBarChart, Fish, HandHeart, LayoutDashboard, Leaf, LineChart, MapPin, Menu, Settings2, HeartHandshake, ListChecks, Scale, ShieldCheck, Sprout, TrendingUp, UserCheck, UserCog, Users, Waves, Wheat, X, HardDriveDownload, PenLine } from "lucide-react";
import { useLocation, NavLink } from "react-router-dom";
import { useAccountAuth } from "../../context/AuthContext.jsx";
import { accountIcon } from "../../pages/Account/accountIcons.js";
import { accountKind, accountNav, accountTheme, activeNavKey, activeSideKey } from "../../pages/Account/accountNav.js";
import logo from "../../assets/LOGO OMAg-small.png";

// ─── Nav structure ──────────────────────────────────────────────────────────
// Leaf items carry `to`, which may include a `?tab=` query — the same
// convention FarmersHub/FisherfolkHub already use for their Registry/
// Organizations tabs. Groups are plain { key, label, icon, items }; an item
// may itself be a nested group (an entry with its own `items`) instead of a
// leaf — NavGroup renders those one level deeper — though no group currently
// nests another (Organizations was split out to its own top-level group).

const DASHBOARD_ITEM = { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" };
// Admin/Evaluator: one Disaster module (the /disaster page), shown as its own group like the other sections
// instead of a standalone full-size item. Each entry opens the page on its tab (?tab=farmer | fisheries).
const DISASTER_GROUP = {
  key: "disaster",
  label: "Disaster",
  icon: AlertTriangle,
  items: [
    { to: "/disaster?tab=farmer", icon: Sprout, label: "Crop Disaster" },
    { to: "/disaster?tab=fisheries", icon: Fish, label: "Fisheries Disaster" },
  ],
};

// Reports is one leaf: /reports opens ReportsPage, which has a Report type
// dropdown. The link carries no ?tab=, so isItemActive keeps it highlighted
// on the page and on every /reports?tab=... report. The phone menu
// (StaffPhoneShell) lists it as a one-item group, REPORTS_GROUP.
const REPORTS_ITEM = { to: "/reports", icon: FileBarChart, label: "Reports" };
const REPORTS_GROUP = { key: "reports", label: "Reports", icon: FileBarChart, items: [REPORTS_ITEM] };

// FarmersHub/FisherfolkHub both default to the "registry" tab when the URL
// carries no ?tab= at all (`searchParams.get('tab') || 'registry'`) — this
// mirrors that so a bare /farmers (e.g. an old link, or the farmer detail
// page's back-navigation) still correctly highlights "Farmers", not nothing.
// /disaster mirrors the same idea: a bare /disaster opens the Crop view (see AdminDisasterPage).
const DEFAULT_TAB_BY_PATH = { "/farmers": "registry", "/fisherfolk": "registry", "/disaster": "farmer", "/fisheries-monitoring": "stocking", "/my-organization": "members" };

// A Focal Person's one entry in place of Registration and Cooperatives (utils/staffMenu.js).
const BARANGAY_GROUP = {
  key: "registration",
  label: "Barangay Management",
  icon: MapPin,
  single: true,
  items: [{ to: "/barangays", icon: MapPin, label: "Barangay Management" }],
};

const GROUPS = [
  {
    key: "registration",
    label: "Registration",
    icon: ClipboardList,
    items: [
      { to: "/farmers?tab=registry", icon: Users, label: "Farmers" },
      { to: "/fisherfolk?tab=registry", icon: Fish, label: "Fisherfolk" },
      { to: "/citizen-accounts", icon: UserCheck, label: "Citizen Accounts" },
    ],
  },
  {
    key: "organization-management",
    label: "Organizations",
    icon: Building2,
    items: [
      { to: "/farmers?tab=organizations", icon: Users, label: "Farmers Organizations" },
      { to: "/fisherfolk?tab=organizations", icon: Fish, label: "Fisherfolk Organizations" },
      { to: "/cooperative-accounts", icon: UserCheck, label: "Organization Accounts" },
    ],
  },
  {
    key: "crop-management",
    label: "Crop Management",
    icon: Wheat,
    items: [
      { to: "/crop-records", icon: Sprout, label: "Parcel Records" },
      { to: "/crop-monitoring", icon: BarChart2, label: "Crop Monitoring" },
    ],
  },
  {
    key: "fisheries-management",
    label: "Fisheries Management",
    icon: Waves,
    // Aquaculture Records lists and starts the production cycles (like Parcel Records); Aquaculture Monitoring watches them.
    // Monitoring is one page with two views (?tab=stocking | ?tab=capture): each gets its own menu entry instead of tabs inside the page.
    items: [
      { to: "/aquaculture-records", icon: ClipboardList, label: "Aquaculture Records" },
      { to: "/fisheries-monitoring?tab=stocking", icon: Waves, label: "Aquaculture Monitoring" },
      { to: "/fisheries-monitoring?tab=capture", icon: Fish, label: "Capture Monitoring" },
    ],
  },
  {
    key: "forecasting",
    label: "Forecasting",
    icon: LineChart,
    items: [
      { to: "/forecasting", icon: TrendingUp, label: "Crop Forecasting" },
      { to: "/fisheries-forecasting", icon: TrendingUp, label: "Fisheries Forecasting" },
    ],
  },
  {
    key: "assistance-management",
    label: "Assistance",
    icon: HandHeart,
    items: [
      { to: "/crop-assistance", icon: Sprout, label: "Crop Assistance" },
      { to: "/fisheries-assistance", icon: Fish, label: "Fisheries Assistance" },
    ],
  },
];

const ADMIN_GROUP = {
  key: "admin",
  label: "Admin",
  icon: ShieldCheck,
  adminOnly: true,
  items: [
    { to: "/crop-settings", icon: Leaf, label: "Crop Settings" },
    { to: "/fisheries-settings", icon: Settings2, label: "Fisheries Settings" },
    { to: "/activity-settings", icon: Activity, label: "Activity Settings" },
    { to: "/assistance-settings", icon: HeartHandshake, label: "Assistance Settings" },
    { to: "/classification-settings", icon: ListChecks, label: "Classification Settings" },
    { to: "/harvest-unit-settings", icon: Scale, label: "Harvest Unit Settings" },
    { to: "/users", icon: UserCog, label: "User Management" },
    { to: "/backup", icon: HardDriveDownload, label: "Backup & Restore" },
    { to: "/signatories", icon: PenLine, label: "Signatories" },
  ],
};

// ─── Path/tab matching ──────────────────────────────────────────────────────

function splitTo(to) {
  const [path, query] = to.split("?");
  return { path, tab: new URLSearchParams(query || "").get("tab") };
}

// Exact match used both to highlight the active leaf item AND to decide
// whether a group/sub-group should auto-expand. Pathname must match; if the
// link specifies a ?tab=, the current tab must agree too (falling back to
// DEFAULT_TAB_BY_PATH when the URL carries no tab at all) — this is what
// keeps "Farmers" and "Farmers Organizations" (same pathname, different tab)
// from both lighting up, and what stops the Organizations sub-group from
// auto-expanding while merely viewing the plain Farmers registry.
function isItemActive(to, location) {
  const { path, tab } = splitTo(to);
  const isSubRoute = location.pathname !== path && location.pathname.startsWith(path + "/");
  if (isSubRoute) {
    // Sub-routes (e.g. /farmers/123) aren't tab-addressable — only the
    // path's default-tab item (or a tab-less item) claims them.
    return !tab || tab === DEFAULT_TAB_BY_PATH[path];
  }
  if (location.pathname !== path) return false;
  if (!tab) return true;
  const currentTab = new URLSearchParams(location.search).get("tab");
  if (currentTab === tab) return true;
  return !currentTab && tab === DEFAULT_TAB_BY_PATH[path];
}

function flattenLeaves(items) {
  return items.flatMap((item) => (item.items ? flattenLeaves(item.items) : [item]));
}

function groupContainsPath(group, location) {
  return flattenLeaves(group.items).some((leaf) => isItemActive(leaf.to, location));
}

// ─── Leaf item ──────────────────────────────────────────────────────────────

// `active` (optional) overrides the address match: an account's main entries are lit by its own menu rules (activeNavKey).
function LeafItem({ to, icon: Icon, label, isCollapsed, depth = 0, active }) {
  const location = useLocation();
  const isActive = active ?? isItemActive(to, location);

  if (isCollapsed) {
    return (
      <NavLink to={to}>
        <div
          className={[
            "relative w-10 h-10 flex items-center justify-center rounded-[10px] mx-auto mb-0.5 cursor-pointer group",
            "transition-[background-color,box-shadow,transform] duration-200 ease-in-out will-change-transform hover:translate-x-0.5",
            isActive ? "bg-nav-active" : "hover:bg-white/5",
          ].join(" ")}
        >
          <Icon className={`w-[18px] h-[18px] ${isActive ? "text-nav-item-on" : "text-nav-item"}`} aria-hidden="true" />
          <div className="absolute left-[calc(100%+8px)] top-1/2 -translate-y-1/2 bg-[color:var(--color-primary-deep)] text-white text-[12px] px-2.5 py-1 rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-50 shadow-md">
            {label}
          </div>
        </div>
      </NavLink>
    );
  }

  return (
    <NavLink to={to}>
      <div
        className={[
          "relative flex items-center gap-2.5 rounded-[8px] text-[13px] cursor-pointer mb-0.5",
          "transition-[background-color,color] duration-200 ease-in-out",
          // Sub-items sit further in and carry no icon of their own — the
          // reference hangs them off the group's vertical rail instead.
          // Indent is measured from the rail the parent group draws, not
          // from the sidebar edge — the rail already carries the offset.
          depth > 0 ? "py-[7px] pl-4 pr-3 mr-2" : "px-3 py-2.5 mx-2",
          isActive
            ? "bg-nav-active text-nav-item-on font-medium"
            : "text-nav-item hover:bg-white/5 hover:text-nav-item-on",
        ].join(" ")}
      >
        {depth === 0 && (
          <Icon className="w-[18px] h-[18px] flex-shrink-0" aria-hidden="true" />
        )}
        <span className="text-[13px] leading-snug">{label}</span>
      </div>
    </NavLink>
  );
}

// ─── Collapsible group ──────────────────────────────────────────────────────
// Renders a top-level nav section (Registration Management, Organization
// Management, etc.). Also handles a nested sub-group one level deeper, should
// an item ever carry its own `items` again — none currently do.

function NavGroup({ group, isCollapsed, depth = 0 }) {
  const GroupIcon = group.icon;
  const location = useLocation();
  const [open, setOpen] = useState(() => groupContainsPath(group, location));

  // Auto-expand when navigation brings the user inside this group — does not
  // forcibly collapse a group the user opened manually elsewhere.
  useEffect(() => {
    if (groupContainsPath(group, location)) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search]);

  if (isCollapsed) {
    // Icon-collapsed sidebar mode: group headers carry no icon of their own
    // and collapse/expand has no meaning with no labels visible, so every
    // leaf renders as a flat icon in place, same as before groups existed.
    return (
      <>
        {group.items.map((item) =>
          item.items ? (
            <NavGroup key={item.key || item.label} group={item} isCollapsed={isCollapsed} />
          ) : (
            <LeafItem key={item.to} {...item} isCollapsed={isCollapsed} />
          ),
        )}
      </>
    );
  }

  return (
    <div className={depth === 0 ? "mt-4" : "mt-1 mb-1"}>
      {/* Font-size/weight are set on the inner <span>, not this <button> —
          index.css's `button, input, select, textarea { font: inherit }`
          is unlayered CSS, which beats Tailwind's layered utilities on the
          button element itself regardless of specificity (CSS Cascade
          Layers: unlayered always wins). `color` isn't part of the `font`
          shorthand, so it's unaffected and stays here; children inherit it
          normally. */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={[
          "flex w-full items-center justify-between text-left rounded-[var(--radius-sm)] transition-colors duration-200 ease-in-out cursor-pointer hover:text-nav-item-on",
          // ADMIN is the reference's one coloured group label — it marks the
          // privileged section, and every item under it is admin-gated, so
          // the colour is carrying meaning rather than decorating.
          group.adminOnly ? "text-nav-admin" : "text-nav-label",
          depth === 0 ? "px-4 py-2" : "px-3 py-2 pl-9",
        ].join(" ")}
      >
        <span
          className={[
            "flex items-center gap-2 min-w-0",
            depth === 0
              ? "text-[11px] font-semibold uppercase tracking-[0.06em]"
              : "text-[11px] font-medium",
          ].join(" ")}
        >
          {depth === 0 && GroupIcon && (
            <GroupIcon className="w-[14px] h-[14px] flex-shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{group.label}</span>
        </span>
        <ChevronDown
          size={depth === 0 ? 12 : 11}
          className={`transition-transform duration-200 ease-in-out flex-shrink-0 ${open ? "" : "-rotate-90"}`}
          aria-hidden="true"
        />
      </button>
      <div
        className={[
          "grid transition-[grid-template-rows] duration-[250ms] ease-in-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        ].join(" ")}
      >
        {/* The reference hangs sub-items off a hairline rail rather than
            indenting them with a dot each. Sits at the group icon's centre. */}
        <div className="overflow-hidden min-h-0">
          <div className={depth === 0 ? "border-l border-nav-rail ml-[22px]" : ""}>
          {group.items.map((item) =>
            item.items ? (
              <NavGroup key={item.key || item.label} group={item} isCollapsed={isCollapsed} depth={depth + 1} />
            ) : (
              <LeafItem key={item.to} {...item} isCollapsed={isCollapsed} depth={depth} />
            ),
          )}
          </div>
        </div>
      </div>
    </div>
  );
}

// A top-level link that looks like a group heading (same size, case and icon as REGISTRATION, DISASTER, ...) but has nothing to open:
// used for Reports, which is one page, so it is no bigger than the sections around it. The page it opens is highlighted.
function GroupLink({ to, icon: Icon, label, isCollapsed }) {
  const location = useLocation();
  if (isCollapsed) return <LeafItem to={to} icon={Icon} label={label} isCollapsed />;
  const isActive = isItemActive(to, location);
  return (
    <NavLink to={to} className="mt-4 block">
      <div
        className={[
          "flex items-center gap-2 px-4 py-2 rounded-[var(--radius-sm)] transition-colors duration-200 ease-in-out cursor-pointer",
          isActive ? "bg-nav-active text-nav-item-on" : "text-nav-label hover:text-nav-item-on",
        ].join(" ")}
      >
        <Icon className="w-[14px] h-[14px] flex-shrink-0" aria-hidden="true" />
        <span className="truncate text-[11px] font-semibold uppercase tracking-[0.06em]">{label}</span>
      </div>
    </NavLink>
  );
}

function Sidebar({ isOpen, onClose, isCollapsed }) {
  const { user, isFisherfolk, isFarmer, isOrg, orgType } = useAccountAuth();
  const location = useLocation();
  // A farmer, fisherfolk or organization account: its own menu (pages/Account/accountNav.js), the same five entries as its phone tab
  // bar. The first four are plain links; More opens in place and holds the rest. A member of an organization can also borrow equipment.
  const kind = accountKind({ isFarmer, isFisherfolk, isOrg, orgType });
  const isMember = (user?.linked_record?.organization_names?.length || 0) > 0;
  const ownNav = kind ? accountNav(kind, { isMember }) : null;
  // An organization's computer sidebar lists its working pages in the open (`side`) and keeps the rest under More (`sideMore`); the phone's five
  // tabs and More screen read `main` and `more`.
  const ownActive = ownNav ? (ownNav.side ? activeSideKey(ownNav, location.pathname, location.search) : activeNavKey(ownNav, location.pathname, location.search)) : null;
  const ownEntries = ownNav ? (ownNav.side || ownNav.main).filter((entry) => entry.key !== "more") : [];
  const moreEntries = ownNav ? (ownNav.sideMore || ownNav.more) : [];
  const moreGroup = ownNav && { key: "more", label: "More", icon: Menu, items: moreEntries.map((entry) => ({ to: entry.to, icon: accountIcon(entry.icon), label: entry.label })) };
  const isAdmin = user?.role === "ADMIN";

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity md:hidden ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
      />

      <aside
        className={[
          "bg-nav-bg flex flex-col fixed left-0 top-14 md:top-0 bottom-0 z-50 md:z-20 overflow-y-auto transition-all duration-300",
          isOpen
            ? "translate-x-0 shadow-xl"
            : "-translate-x-full md:translate-x-0",
        ].join(" ")}
        // Width is driven inline, not by toggling between a Tailwind scale
        // class (w-16) and an arbitrary-value class (w-[248px]): confirmed
        // live that Tailwind's dev-mode JIT can leave the just-switched-to
        // class with no generated CSS rule at all, so the DOM class updates
        // but the computed width silently stays at its previous value until
        // a full reload regenerates the stylesheet — the exact "state
        // updated but the visual didn't apply live" bug. An inline style
        // has no generation step, so it can't hit that gap.
        style={{ width: isCollapsed ? '64px' : '248px' }}
        // Fisherfolk and fisherfolk organization accounts get the fisheries blue rail (index.css [data-nav-theme="fisherfolk"]),
        // the colour of their phone header and buttons; every other role keeps the default green.
        data-nav-theme={kind && accountTheme(kind) === "fish" ? "fisherfolk" : undefined}
      >
        {/* Logo area — h-14 + md:top-0 on the aside makes this header fill the
            top-left corner flush with the navbar (no gap above the wordmark) */}
        <div className="h-[96px] flex items-center px-4 flex-shrink-0">
          {isCollapsed ? (
            <img
              src={logo}
              alt="OMAg Aringay seal"
              className="w-12 h-12 object-contain mx-auto"
            />
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <img src={logo} alt="OMAg Aringay seal" className="w-[68px] h-[68px] flex-shrink-0 object-contain" />
              <p className="text-[13px] font-semibold text-nav-item-on leading-snug">
                Aringay,
                <br />
                La Union
              </p>
            </div>
          )}
          <button
            className="press-scale ml-auto rounded-lg p-1.5 text-nav-item transition-colors duration-200 hover:bg-white/10 hover:text-nav-item-on md:hidden"
            onClick={onClose}
            type="button"
            aria-label="Close menu"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-3">
          {ownNav ? (
            <>
              {ownEntries.map((entry) => (
                <LeafItem key={entry.key} to={entry.to} icon={accountIcon(entry.icon)} label={entry.label} isCollapsed={isCollapsed} active={ownActive === entry.key} />
              ))}
              {isCollapsed && <div className="mx-auto w-8 border-t border-nav-rail my-2" />}
              <NavGroup group={moreGroup} isCollapsed={isCollapsed} />
            </>
          ) : (
            <>
              <LeafItem {...DASHBOARD_ITEM} isCollapsed={isCollapsed} />

              {isCollapsed && <div className="mx-auto w-8 border-t border-nav-rail my-2" />}

              {menuFor(staffGroups(GROUPS, { isFocal: user?.role === "EVALUATOR", barangays: BARANGAY_GROUP }), user?.sector_limit).map((group) => (
                group.single
                  ? <GroupLink key={group.key} {...group.items[0]} isCollapsed={isCollapsed} />
                  : <NavGroup key={group.key} group={group} isCollapsed={isCollapsed} />
              ))}

              {menuFor([DISASTER_GROUP], user?.sector_limit).map((group) => <NavGroup key={group.key} group={group} isCollapsed={isCollapsed} />)}

              {menuFor([REPORTS_GROUP], user?.sector_limit).length > 0 && <GroupLink {...REPORTS_ITEM} isCollapsed={isCollapsed} />}

              {isAdmin && (
                <>
                  {isCollapsed && <div className="mx-auto w-8 border-t border-nav-rail my-2" />}
                  <NavGroup group={ADMIN_GROUP} isCollapsed={isCollapsed} />
                </>
              )}
            </>
          )}
        </nav>
      </aside>
    </>
  );
}

export default Sidebar;

// The staff phone shell (StaffPhoneShell) builds its bottom-tab menu from these same groups, so the sidebar stays the one
// place the navigation is defined.
// eslint-disable-next-line react-refresh/only-export-components
export { ADMIN_GROUP, BARANGAY_GROUP, DASHBOARD_ITEM, DISASTER_GROUP, GROUPS, REPORTS_GROUP, isItemActive };
