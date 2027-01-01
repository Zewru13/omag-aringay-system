import { useEffect, useRef, useState } from "react";
import { Building2, CalendarDays, Check, HandHelping, Landmark, Mail, MapPin, Package, Phone, Plus, Search, Trash2, Upload, UserCog, UserRound, UserX } from "lucide-react";
import { useParams, useSearchParams } from "react-router-dom";
import api from "../../api/axiosInstance.js";
import ActivateCitizenAccountButton from "../../components/ActivateCitizenAccountButton.jsx";
import ImportFileModal from "../../components/ImportFileModal.jsx";
import PageLayout from "../../components/Layout/PageLayout.jsx";
import { AvatarBox, FieldItem, InfoCard, ProfileHero, SectionTitle } from "../../components/Profile/ProfileKit.jsx";
import Button from "../../components/UI/Button.jsx";
import ViewSection from "../../components/UI/ViewSection.jsx";
import StatusPill from "../../components/UI/StatusPill.jsx";
import Tabs from "../../components/UI/Tabs.jsx";
import ModalShell from "../../components/UI/ModalShell.jsx";
import ComboboxWithOther from "../../components/UI/ComboboxWithOther.jsx";
import ConfirmDialog from "../../components/UI/ConfirmDialog.jsx";
import { baseInputClasses } from "../../components/UI/FormField.jsx";
import { DetailTable, FormCell, FormRow, FormRows, FormSection } from "../../components/UI/FormTable.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { AddEquipmentModal as AddEquipmentTypeModal } from "../../components/AddOptions/AddOptionWindows.jsx";
import { canAddOptions } from "../../utils/addOptions.js";
import { useToast } from "../../context/ToastContext.jsx";
import useSuggestSearch from "../../hooks/useSuggestSearch.js";
import { apiMessage, availabilityOf, conditionTone, groupEquipment, openRequestCount } from "../../utils/equipmentLoans.js";
import { splitLoans } from "../../utils/borrowerGroups.js";
import { filterOptions } from "../../utils/orgListFilter.js";
import { agencyLabel } from "./agencyOptions.js";
import { addressText } from "./organizationProfile.js";
import BorrowedPanel from "./BorrowedPanel.jsx";
import ReturnedTable from "./ReturnedTable.jsx";
import ConfirmedForMembersPanel from "./ConfirmedForMembersPanel.jsx";
import EquipmentGroupBody from "./EquipmentGroupBody.jsx";
import LendEquipmentForm from "./LendEquipmentForm.jsx";
import { END_TERM_REASONS, endTermRequest } from "./endTermReasons.js";
import OrgCompactList from "./OrgCompactList.jsx";
import { OFFICER_POSITIONS, firstFreeOfficerPosition, heldPositions, holdersByPerson, positionLabel, takenForLine } from "./positionRules.js";
import { addBatch, addButtonLabel, batchMessage, isChosen, positionLines, setChosenPosition, toggleChosen } from "./memberBatch.js";
import { memberRefusal } from "./registrationMembers.js";
import useEquipmentOptions from "../../hooks/useEquipmentOptions.js";
import { equipmentToServer } from "../../utils/equipmentNames.js";
import { FARMERS_EQUIPMENT, FISHERFOLK_EQUIPMENT } from "./registrationEquipment.js";
import {
  ChangeConditionDialog, EquipmentHistoryDialog, LendDialog, RepairDialog,
} from "./EquipmentActionDialogs.jsx";
import DraftBanner from "../../components/UI/DraftBanner.jsx";
import useDraftForm, { useDraftField } from "../../hooks/useDraftForm.js";
import { formatDate as formatSharedDate } from "../../utils/dateFormat.js";
import useConfirm from '../../components/UI/useConfirm.jsx'
import { summaryLines } from '../../utils/confirmGate.js'
import useKeptState from "../../hooks/useKeptState.js";

// ─── Shared helpers ───────────────────────────────────────────────────────────

const formatDate = formatSharedDate;

const POSITIONS = [
  "President",
  "Chairperson",
  "Vice President",
  "Vice Chairperson",
  "Secretary",
  "Treasurer",
  "Auditor",
  "Board Member",
  "Manager",
  "Member",
];

function positionTone(pos) {
  if (pos === "President") return "navy";
  if (pos === "Chairperson" || pos === "Vice Chairperson") return "green";
  if (["Vice President", "Secretary", "Treasurer", "Auditor"].includes(pos)) return "blue";
  if (["Board Member", "Manager"].includes(pos)) return "amber";
  return "slate";
}

// Header actions of the member / equipment / officer cards: two equal buttons on a phone, natural width from `sm` up.
const ACTION_ROW = "grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center";
const BTN_BASE = "flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[12px] font-medium transition-colors sm:px-4 sm:text-[13px]";
const BTN_OUTLINE = `${BTN_BASE} border border-[#C8D5C8] bg-white text-[#1B4D2E] hover:bg-[#F0F4F0]`;
const BTN_SOLID = `${BTN_BASE} bg-[#1B4D2E] text-white hover:bg-[#235E38]`;

// ─── Add Member Modal ─────────────────────────────────────────────────────────

// Today's date in the user's own timezone (toISOString() is UTC, which is yesterday before 08:00 in the Philippines).
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Also opened from the organization account's own pages (pages/Account).
// Several people can be added in one step: search a name, pick the person, search another, pick again, then Add. The people picked stay in the
// table below the search while the search changes. Each is sent on its own (see memberBatch.js), so one refusal does not stop the others.
export function AddMemberModal({ type, organizationId, organizationName, own = false, held = new Set(), onClose, onSuccess }) {
  const [confirm, confirmDialog] = useConfirm()
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`org-add-members:${type}:${organizationId}`);
  const [chosen, setChosen] = useDraftField(draft, 'chosen', []);
  // An organization adds members as of today (the same default its older portal used); staff enter the date.
  const [dateJoined, setDateJoined] = useDraftField(draft, 'dateJoined', own ? localToday() : "");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Set when the server refuses people until staff choose whether this organization becomes their main (their other active memberships have no
  // main). `queue` holds them, asked one at a time; `run` keeps what was already added or refused in this step.
  const [queue, setQueue] = useState([]);
  const [run, setRun] = useState({ total: 0, added: 0, failures: [] });
  const [submittedIsMain, setSubmittedIsMain] = useState(undefined);
  const mainChoice = queue[0] || null;

  const searchEndpoint = type === "farmers" ? "/farmers/" : "/fisheries/fisherfolk/";
  const memberKey = type === "farmers" ? "farmer" : "fisherfolk";
  const idDisplayLabel = "RSBSA No.";
  // The organization-scoped candidate search returns a masked id hint instead of the full registry number.
  const idOf = (item) => (own ? item.id_hint : item.rsbsa_number);
  const plural = type === "farmers" ? "farmers" : "fisherfolk";

  // Suggestions appear as staff type a name or ID number; the only people
  // offered are registry records, and each is picked from the list.
  const { results, isSearching, hasSearched } = useSuggestSearch(
    search,
    (q) => (own
      ? api.get(`/organizations/${type}/${organizationId}/member-search/`, { params: { search: q } })
      : api.get(`${searchEndpoint}?search=${encodeURIComponent(q)}`))
      .then((r) => (Array.isArray(r.data) ? r.data : (r.data.results || []))),
  );

  const payloadOf = (entry, isMain) => ({
    [memberKey]: entry.person.id,
    position: own ? "Member" : entry.position,
    date_joined: dateJoined,
    ...(isMain === undefined ? {} : { is_main: isMain }),
  });
  const post = (payload) => api.post(`/organizations/${type}/${organizationId}/members/`, payload);

  // The step is over when nobody is left to ask: tell what happened. Everything went in -> close; otherwise keep the refused people on the list.
  const finish = (summary) => {
    setRun({ total: 0, added: 0, failures: [] });
    setQueue([]);
    if (summary.added > 0) onSuccess();
    const outcome = batchMessage(summary.total, summary.failures);
    if (outcome.text) showToast(outcome.text, outcome.kind === "ok" ? "success" : "error");
    if (summary.failures.length === 0) {
      draft.clear();
      onClose();
      return;
    }
    const left = new Set(summary.failures.map((f) => f.entry.person.id));
    setChosen((list) => list.filter((c) => left.has(c.person.id)));
    setError(`Not added: ${summary.failures.map((f) => `${f.name} ${f.reason}`).join("; ")}.`);
  };

  const submitPick = async () => {
    setError("");
    if (!(await confirm({
      title: `Add ${chosen.length} member${chosen.length === 1 ? '' : 's'}?`,
      lines: summaryLines([['Organization', organizationName]]),
    }))) return
    setIsSubmitting(true);
    try {
      const { added, failed, needMain } = await addBatch({ chosen, post, body: (entry) => payloadOf(entry), own });
      const summary = { total: chosen.length, added: added.length, failures: failed };
      if (needMain.length > 0) {
        setRun(summary);
        setQueue(needMain);
        setChosen((list) => list.filter((c) => !added.some((a) => a.person.id === c.person.id)));
      } else {
        finish(summary);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // The answer to the main-organization question for the first person in the queue (null = skip them).
  const answerMain = async (isMain) => {
    const { entry } = mainChoice;
    setSubmittedIsMain(isMain);
    setIsSubmitting(true);
    let next = { ...run };
    try {
      if (isMain === null) {
        next = { ...next, failures: [...next.failures, { entry, name: entry.person.full_name, reason: "was not added (main organization not chosen)" }] };
      } else {
        try {
          await post(payloadOf(entry, isMain));
          next = { ...next, added: next.added + 1 };
        } catch (err) {
          next = { ...next, failures: [...next.failures, { entry, name: entry.person.full_name, reason: err.response?.data?.detail || memberRefusal(err.response?.data) }] };
        }
      }
    } finally {
      setIsSubmitting(false);
    }
    const rest = queue.slice(1);
    if (rest.length > 0) {
      setRun(next);
      setQueue(rest);
    } else {
      finish(next);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (chosen.length === 0) {
      setError(`Search for and pick at least one ${type === "farmers" ? "farmer" : "fisherfolk"} first.`);
      return;
    }
    if (!dateJoined) {
      setError("Date joined is required.");
      return;
    }
    submitPick();
  };

  if (mainChoice) {
    const person = mainChoice.entry.person;
    const left = queue.length - 1;
    return (
      <ModalShell
        title="Choose Main Organization"
        onClose={onClose}
        maxWidth="max-w-xl"
        footer={
          <>
            <Button onClick={() => answerMain(null)} disabled={isSubmitting} type="button" variant="outline">
              Skip this person
            </Button>
            <Button onClick={() => answerMain(false)} isLoading={isSubmitting && submittedIsMain === false} disabled={isSubmitting} type="button" variant="outline">
              Add, but not as main
            </Button>
            <Button onClick={() => answerMain(true)} isLoading={isSubmitting && submittedIsMain === true} disabled={isSubmitting} type="button" variant="primary">
              Make {organizationName} their main
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <DetailTable
            title="Main Organization"
            columns={1}
            fields={[
              { label: "Member", value: person.full_name },
              { label: "Already in", value: mainChoice.otherNames.join(", ") },
              { label: "Adding to", value: organizationName },
            ]}
          />
          <p className="text-[14px] leading-relaxed text-[#1A2B1A]">
            {person.full_name} has no main organization yet. Should {organizationName} be
            their main?
          </p>
          <p className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-[12px] text-[#7A8E7A]">
            {left > 0 ? `${left} more ${left === 1 ? "person needs" : "people need"} the same answer after this one. ` : ""}They have not been added yet. Skip them to leave them out.
          </p>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell
      title="Add Members"
      subtitle={`Search and pick as many registered ${plural} as you need, then add them together.`}
      maxWidth="max-w-3xl"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} type="button" variant="outline">
            Cancel
          </Button>
          <Button isLoading={isSubmitting} disabled={chosen.length === 0} type="submit" form="add-member-form" variant="primary">
            {addButtonLabel(chosen.length)}
          </Button>
        </>
      }
    >
      <form id="add-member-form" className="space-y-3" onSubmit={handleSubmit}>
        <DraftBanner draft={draft} />
        <FormSection title="Find Members">
          <FormRows label="Find members">
            <FormRow>
              <FormCell label={`Search ${type === "farmers" ? "Farmer" : "Fisherfolk"}`} wide>
                <input
                  className={baseInputClasses}
                  placeholder="Name or ID number..."
                  aria-label={`Search ${type === "farmers" ? "Farmer" : "Fisherfolk"}`}
                  autoComplete="off"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter picks the first suggestion instead of submitting the form.
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (results[0] && !isChosen(chosen, results[0].id)) setChosen((list) => toggleChosen(list, results[0]));
                    }
                  }}
                />
                <p className="mt-1.5 text-[12px] text-[#7A8E7A]">
                  Only registered {plural} can be added. Pick a person from the list, then search for the next one: everyone you pick stays in the table below.
                </p>

                {/* Results: a click picks the person, a second click takes them off again */}
                {results.length > 0 && (
                  <div className={`mt-2 max-h-48 overflow-y-auto rounded-xl border border-[#E2E8E2] transition-opacity duration-150 ${isSearching ? "opacity-60" : ""}`}>
                    {results.map((item) => {
                      const picked = isChosen(chosen, item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={picked}
                          onClick={() => setChosen((list) => toggleChosen(list, item))}
                          className={`flex w-full items-start gap-2 rounded-lg p-2 text-left text-[13px] transition-colors ${
                            picked ? "bg-[#EBF5EE] font-semibold text-[#1B4D2E]" : "hover:bg-[#F9FAF9]"
                          }`}
                        >
                          <span aria-hidden="true" className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${picked ? "border-[#1B4D2E] bg-[#1B4D2E] text-white" : "border-slate-300 bg-white"}`}>
                            {picked && <Check size={12} />}
                          </span>
                          <span>
                            <span className="font-medium text-[#1A2B1A]">{item.full_name}</span>
                            <span className="ml-2 text-[#7A8E7A]">{idDisplayLabel}: {idOf(item)}</span>
                            {own && item.current_organizations?.length > 0 && (
                              <span className="mt-0.5 block text-[11px] text-[#7A8E7A]">
                                Also in: {item.current_organizations.map((o) => o.name).join(", ")}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {hasSearched && results.length === 0 && (
                  <p className="mt-2 text-[13px] text-[#7A8E7A]">
                    No results. Try a different name or ID.
                  </p>
                )}
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        <FormSection title="Members to Add">
          {chosen.length === 0 ? (
            <p className="px-3 py-3 text-[13px] text-[#7A8E7A]">Nobody picked yet. Search above and pick the people to add.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[28rem] text-sm" aria-label="Members to add">
                <thead className="bg-[#F0F4F0]">
                  <tr>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-[#4A5E4A]">Member</th>
                    {!own && <th className="w-48 px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-[#4A5E4A]">Position</th>}
                    <th className="w-12 px-3 py-2"><span className="sr-only">Remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {chosen.map((c) => {
                    const off = takenForLine(held, positionLines(chosen), c.person.id);
                    return (
                      <tr key={c.person.id} className="border-t border-[#F0F4F0]">
                        <td className="px-3 py-2">
                          <span className="block text-[13px] font-medium text-[#1A2B1A]">{c.person.full_name}</span>
                          <span className="block text-[11.5px] text-[#7A8E7A]">{idDisplayLabel}: {idOf(c.person)}</span>
                        </td>
                        {!own && (
                          <td className="px-3 py-2">
                            <select
                              className={baseInputClasses}
                              aria-label={`Position of ${c.person.full_name}`}
                              value={c.position}
                              onChange={(e) => setChosen((list) => setChosenPosition(list, c.person.id, e.target.value))}
                            >
                              {POSITIONS.map((p) => (
                                <option key={p} value={p} disabled={p !== "Member" && off.has(p)}>
                                  {positionLabel(p, off)}
                                </option>
                              ))}
                            </select>
                          </td>
                        )}
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            title={`Remove ${c.person.full_name}`}
                            aria-label={`Remove ${c.person.full_name}`}
                            onClick={() => setChosen((list) => list.filter((x) => x.person.id !== c.person.id))}
                            className="rounded-md p-1.5 text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </FormSection>

        <FormSection title="Date Joined">
          <FormRows label="Date joined">
            <FormRow>
              <FormCell label="Date Joined" required wide>
                <input
                  className={`${baseInputClasses} sm:max-w-xs`}
                  required
                  type="date"
                  aria-label="Date Joined"
                  value={dateJoined}
                  max={localToday()}
                  onChange={(e) => setDateJoined(e.target.value)}
                />
                <p className="mt-1.5 text-[12px] text-[#7A8E7A]">The same date is used for everyone added together.</p>
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
            {error}
          </p>
        )}

      </form>
      {confirmDialog}
    </ModalShell>
  );
}

// ─── Member Search Input (officer assignment — this organization's members only) ──

function MemberSearchInput({ type, organizationId, onSelect, selected, holders = new Map() }) {
  const [query, setQuery] = useState("");
  const [showDrop, setShowDrop] = useState(false);
  const wrapperRef = useRef(null);

  // Batch (Phase B): both domains' member-search results are real join
  // rows now — `item.id` is the JOIN ROW id, not the person's, on either
  // side (matches the Members tab shape below).
  const getId = (item) => (type === "farmers" ? item.farmer : item.fisherfolk);
  const getName = (item) => (type === "farmers" ? item.farmer_full_name : item.fisherfolk_full_name);
  const getBarangay = (item) => (type === "farmers" ? item.farmer_barangay : item.fisherfolk_barangay);

  // Stale answers are thrown away (the server can take seconds, so an older,
  // slower answer used to overwrite the one being waited for).
  const { results, isSearching: searching, failed, active } = useSuggestSearch(
    selected?.id ? "" : query,
    (q) => api
      .get(`/organizations/${type}/${organizationId}/members/`, { params: { search: q, active_only: true } })
      .then((r) => (Array.isArray(r.data) ? r.data : r.data.results || []).slice(0, 10)),
  );

  const handleChange = (e) => {
    setQuery(e.target.value);
    setShowDrop(true);
  };

  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setShowDrop(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSelect = (item) => {
    onSelect({ id: getId(item), full_name: getName(item), barangay: getBarangay(item) });
    setQuery(getName(item));
    setShowDrop(false);
  };

  const displayValue = selected?.id ? selected.full_name : query;

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#A8BCA8] pointer-events-none" />
        <input
          className={`${baseInputClasses} pl-8`}
          placeholder="Search this organization's members…"
          value={displayValue}
          onChange={handleChange}
          onFocus={() => {
            if (results.length > 0) setShowDrop(true);
          }}
        />
      </div>
      {showDrop && (
        <div className={`mt-1 w-full rounded-xl border border-[#E2E8E2] bg-white max-h-52 overflow-y-auto transition-opacity ${searching && results.length > 0 ? "opacity-60" : ""}`}>
          {results.length === 0 ? (
            <p className="px-4 py-3 text-xs text-[#7A8E7A]">
              {!active ? "Type at least 2 characters." : searching ? "Searching…" : failed ? "Search failed — please try again." : "No matching members in this organization."}
            </p>
          ) : (
            results.map((item) => {
              // One position per person: someone who already holds one is listed but cannot be picked.
              const holds = holders.get(getId(item));
              return (
                <button
                  key={getId(item)}
                  type="button"
                  disabled={!!holds}
                  onMouseDown={() => { if (!holds) handleSelect(item); }}
                  className="flex w-full flex-col items-start px-4 py-2.5 text-left transition-colors enabled:hover:bg-[#F5F7F5] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="text-xs font-semibold text-[#1A2B1A]">{getName(item)}</span>
                  <span className="text-[11px] text-[#7A8E7A]">{holds ? `Already ${holds}. One position per person.` : getBarangay(item)}</span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

// ─── Assign Officer Modal ──────────────────────────────────────────────────────

// Also opened from the organization account's own pages (pages/Account).
export function AssignOfficerModal({ type, organizationId, existingOfficers, members = [], own = false, onClose, onSuccess }) {
  const [confirm, confirmDialog] = useConfirm()
  // A position somebody holds is greyed out in the list (an officer's, or a member's position on the membership), and anyone who already has a
  // position cannot be picked: one position per person, one person per position.
  const taken = heldPositions(existingOfficers, members);
  const holders = holdersByPerson(existingOfficers, members, type);
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`org-assign-officer:${type}:${organizationId}`);
  const [position, setPosition] = useDraftField(draft, 'position', firstFreeOfficerPosition(taken));
  const [selected, setSelected] = useDraftField(draft, 'selected', null);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const memberKey = type === "farmers" ? "farmer" : "fisherfolk";

  const positionFilled = !position || taken.has(position);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected) {
      setError("Please search for and select a member first.");
      return;
    }
    if (positionFilled) {
      setError(own
        ? "This position is currently held by someone else. End their term first (open the officer and choose End term early), then assign the new officer."
        : "This position is currently held by someone else. End their term first before assigning a new officer.");
      return;
    }
    setError("");
    if (!(await confirm({
      title: 'Assign this officer?',
      lines: summaryLines([['Name', selected.full_name], ['Position', position]]),
    }))) return
    setIsSubmitting(true);
    try {
      await api.post(`/organizations/${type}/${organizationId}/officers/`, {
        position,
        [memberKey]: selected.id,
      });
      draft.clear();
      onSuccess();
      onClose();
    } catch (err) {
      const data = err.response?.data;
      setError(data?.[memberKey]?.[0] || data?.detail || "Unable to assign officer.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Assign Officer"
      maxWidth="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} type="button" variant="outline">
            Cancel
          </Button>
          <Button
            isLoading={isSubmitting}
            disabled={positionFilled}
            type="submit"
            form="assign-officer-form"
            variant="primary"
          >
            Assign Officer
          </Button>
        </>
      }
    >
      <form id="assign-officer-form" className="space-y-3" onSubmit={handleSubmit}>
        <DraftBanner draft={draft} />
        <FormSection title="Officer">
          <FormRows label="Officer">
            <FormRow>
              <FormCell label="Position" required wide>
                <select
                  className={baseInputClasses}
                  aria-label="Position"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                >
                  {OFFICER_POSITIONS.map((p) => (
                    <option key={p} value={p} disabled={taken.has(p)}>
                      {positionLabel(p, taken)}
                    </option>
                  ))}
                </select>
                {positionFilled && (
                  <p className="mt-1 text-[11px] text-amber-600">
                    {own
                      ? "Every position is taken. End an officer's term first (open the officer and choose End term early), then assign the new officer."
                      : "Every position is taken. End an officer's term first, then assign the new officer."}
                  </p>
                )}
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Member" required wide>
                <MemberSearchInput
                  type={type}
                  organizationId={organizationId}
                  onSelect={setSelected}
                  selected={selected}
                  holders={holders}
                />
                <p className="mt-1 text-[11px] text-[#7A8E7A]">
                  Only people already a member of this organization can be assigned as an officer.
                </p>
                {selected && (
                  <p className="mt-2 rounded-lg bg-[#EBF5EE] px-3 py-2 text-[13px] font-medium text-[#1B4D2E]">
                    Selected: {selected.full_name}
                  </p>
                )}
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
            {error}
          </p>
        )}

      </form>
      {confirmDialog}
    </ModalShell>
  );
}

// ─── End Term Early Modal ──────────────────────────────────────────────────────
// Replaces the old plain-removal (hard delete) flow. Same required-field
// discipline as CropMonitoringPage's disaster manual-recovery notes:
// Confirm is disabled client-side until the reason is non-empty; the
// backend enforces the same rule regardless.

// Also opened from the organization account's own pages (pages/Account).
export function EndTermModal({ type, officer, onClose, onSuccess }) {
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`org-end-term:${officer.id}`);
  const [reason, setReason] = useDraftField(draft, 'reason', "");
  const [reasonOther, setReasonOther] = useDraftField(draft, 'reasonOther', "");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const { problem, body } = endTermRequest(reason, reasonOther);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      await api.post(`/organizations/${type}/officers/${officer.id}/end-term/`, body);
      draft.clear();
      onSuccess();
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to end this term.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="End Term Early"
      maxWidth="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} type="button" variant="outline">
            Cancel
          </Button>
          <Button
            isLoading={isSubmitting}
            disabled={!reason || (reason === "Other" && !reasonOther.trim())}
            type="submit"
            form="end-term-form"
            variant="primary"
          >
            End Term
          </Button>
        </>
      }
    >
      <form id="end-term-form" className="space-y-3" onSubmit={handleSubmit}>
        <DraftBanner draft={draft} />
        <DetailTable
          title="Officer"
          fields={[
            { label: "Name", value: officer.name },
            { label: "Position", value: officer.position },
          ]}
        />
        <p className="text-[13px] text-[#4A5E4A]">
          End {officer.name}'s term as {officer.position}? This does not remove their organization
          membership — the position becomes vacant and can be assigned to someone new. Their term
          is kept as a permanent historical record, not deleted.
        </p>

        <FormSection title="Term">
          <FormRows label="Term">
            <FormRow>
              <FormCell label="Reason" required wide>
                <ComboboxWithOther
                  options={END_TERM_REASONS}
                  kind="end_term_reason"
                  value={reason}
                  otherValue={reasonOther}
                  thing="reason"
                  onChange={(v) => { setReason(v); setError(""); }}
                  onOtherChange={setReasonOther}
                  placeholder="Select a reason"
                  required
                />
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
            {error}
          </p>
        )}

      </form>
    </ModalShell>
  );
}

// ─── Officer History Modal ──────────────────────────────────────────────────────

// Also opened from the organization account's own pages (pages/Account).
export function OfficerHistoryModal({ history, onClose }) {
  return (
    <ModalShell title="Officer History" onClose={onClose} maxWidth="max-w-3xl">
      {history.length === 0 ? (
        <p className="rounded-lg bg-[#F5F7F5] px-4 py-3 text-[13px] text-[#7A8E7A]">
          No officer history yet.
        </p>
      ) : (
        <>
        {/* Phone: one card per term, so nothing is hidden behind a sideways scroll. */}
        <ul className="space-y-2.5 sm:hidden" aria-label="Officer terms">
          {history.map((officer) => (
            <li key={officer.id} className="rounded-xl border border-[#E2E8E2] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#1A2B1A]">{officer.full_name}</p>
                  <p className="text-[12px] font-semibold text-[#4A5E4A]">{officer.position}</p>
                </div>
                <StatusPill tone={officer.is_active ? "green" : officer.early_exit_reason ? "rose" : "slate"}>
                  {officer.is_active ? "Current" : officer.early_exit_reason ? "Ended Early" : "Completed"}
                </StatusPill>
              </div>
              <p className="mt-2 text-[12px] text-[#4A5E4A]">
                {formatDate(officer.term_start_date)} – {formatDate(officer.term_end_date)}
              </p>
              {officer.early_exit_reason && <p className="mt-1 text-[12px] text-[#7A8E7A]">Reason: {officer.early_exit_reason}</p>}
            </li>
          ))}
        </ul>
        <div className="hidden rounded-xl border border-[#E2E8E2] overflow-hidden overflow-x-auto sm:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#1B4D2E]">
                <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Position</th>
                <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Name</th>
                <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Term Start</th>
                <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Term End</th>
                <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Status</th>
                <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Early-Exit Reason</th>
              </tr>
            </thead>
            <tbody>
              {history.map((officer) => (
                <tr key={officer.id} className="border-t border-[#F0F4F0] hover:bg-[#F5F7F5]">
                  <td className="px-4 py-3 text-[12px] font-semibold text-[#4A5E4A]">{officer.position}</td>
                  <td className="px-4 py-3 text-[13px] text-[#1A2B1A]">{officer.full_name}</td>
                  <td className="px-4 py-3 text-[13px] text-[#4A5E4A]">{formatDate(officer.term_start_date)}</td>
                  <td className="px-4 py-3 text-[13px] text-[#4A5E4A]">{formatDate(officer.term_end_date)}</td>
                  <td className="px-4 py-3">
                    <StatusPill tone={officer.is_active ? "green" : officer.early_exit_reason ? "rose" : "slate"}>
                      {officer.is_active ? "Current" : officer.early_exit_reason ? "Ended Early" : "Completed"}
                    </StatusPill>
                  </td>
                  <td className="px-4 py-3 text-[13px] text-[#4A5E4A]">{officer.early_exit_reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </ModalShell>
  );
}

// ─── Add Equipment Modal ──────────────────────────────────────────────────────

// Also opened from the organization account's own pages (pages/Account).
export function AddEquipmentModal({ type, organizationId, onClose, onSuccess }) {
  const [confirm, confirmDialog] = useConfirm()
  // Crop Settings > Equipment Types for a farmers organization, Fisheries Settings > Equipment Types for a fisherfolk one.
  const knownEquipment = type === "farmers" ? FARMERS_EQUIPMENT : FISHERFOLK_EQUIPMENT;
  const equipmentChoices = useEquipmentOptions(type === "farmers" ? "crop" : "fisheries", knownEquipment);
  // "+ Add equipment type" (Admin and Focal Person; an organization account only picks).
  const { user } = useAuth();
  const canAdd = canAddOptions(user?.role);
  const [addingType, setAddingType] = useState(false);

  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`org-add-equipment:${type}:${organizationId}`);
  const [form, setForm] = useDraftField(draft, 'form', {
    equipment_name: "",
    equipment_name_other: "",
    quantity: 1,
    acquisition_date: "",
    remarks: "",
  });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.equipment_name) {
      setError("Choose the equipment.");
      return;
    }
    if (form.equipment_name === "Other" && !form.equipment_name_other.trim()) {
      setError("Say what the equipment is.");
      return;
    }
    if (!(await confirm({
      title: 'Add this equipment?',
      lines: summaryLines([['Equipment', form.equipment_name === 'Other' ? form.equipment_name_other.trim() : form.equipment_name], ['Quantity', form.quantity]]),
    }))) return
    setIsSubmitting(true);
    try {
      const payload = { ...form };
      if (!payload.acquisition_date) delete payload.acquisition_date;
      // A name the server does not list (one added in Settings) is saved as Other + that name.
      const { name, other } = equipmentToServer(form.equipment_name, form.equipment_name_other, knownEquipment);
      payload.equipment_name = name;
      if (name === "Other") payload.equipment_name_other = other;
      else delete payload.equipment_name_other;
      // New equipment is added in good condition; Change condition records anything else later.
      payload.condition = "Good";
      await api.post(
        `/organizations/${type}/${organizationId}/equipment/`,
        payload,
      );
      draft.clear();
      onSuccess();
      onClose();
    } catch (err) {
      setError(apiMessage(err, "Unable to add equipment."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Add Equipment"
      maxWidth="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} type="button" variant="outline">
            Cancel
          </Button>
          <Button isLoading={isSubmitting} type="submit" form="add-equipment-form" variant="primary">
            Add Equipment
          </Button>
        </>
      }
    >
      <form id="add-equipment-form" className="space-y-3" onSubmit={handleSubmit}>
        <DraftBanner draft={draft} />
        <FormSection title="Equipment">
          <FormRows label="Equipment">
            <FormRow>
              <FormCell label="Equipment Name" required wide>
                <ComboboxWithOther
                  options={equipmentChoices}
                  value={form.equipment_name}
                  otherValue={form.equipment_name_other}
                  onChange={(v) => updateField("equipment_name", v)}
                  onOtherChange={(v) => updateField("equipment_name_other", v)}
                  onAdd={canAdd ? () => setAddingType(true) : null}
                  thing="equipment type"
                  addLabel="+ Add equipment type"
                />
                {addingType && (
                  <AddEquipmentTypeModal domain={type === "farmers" ? "crop" : "fisheries"} existing={equipmentChoices} onClose={() => setAddingType(false)}
                    onSaved={(name) => setForm((prev) => ({ ...prev, equipment_name: name, equipment_name_other: "" }))} />
                )}
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Quantity" required>
                <input
                  className={baseInputClasses}
                  min={1}
                  required
                  type="number"
                  aria-label="Quantity"
                  value={form.quantity}
                  onChange={(e) => updateField("quantity", e.target.value)}
                />
              </FormCell>
              <FormCell label="Acquisition Date">
                <input
                  className={baseInputClasses}
                  type="date"
                  aria-label="Acquisition Date"
                  value={form.acquisition_date}
                  max={localToday()}
                  onChange={(e) => updateField("acquisition_date", e.target.value)}
                />
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Remarks" wide>
                <textarea
                  className={`${baseInputClasses} resize-none h-auto py-2`}
                  rows={2}
                  aria-label="Remarks"
                  value={form.remarks}
                  onChange={(e) => updateField("remarks", e.target.value)}
                />
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
            {error}
          </p>
        )}

      </form>
      {confirmDialog}
    </ModalShell>
  );
}

// ─── Field display ────────────────────────────────────────────────────────────

// Same identity-card + info-card structure as FarmerDetailPage/FisherfolkDetailPage
// (see FarmerDetailPage's own comment for the reference this is built against).
// Farmers Org gets the farmer green, Fisherfolk Org gets the same fisheries
// blue used everywhere else for that domain (--color-cz-fish-header) --
// same idea, different color. Realigned to #155E82 (Phase 2 color fix,
// 2026-09-07) to match --color-cz-fish-header's corrected value.
const FISH_BLUE = "#155E82";

// ─── Main page ────────────────────────────────────────────────────────────────

function OrganizationDetailPage({ own = false }) {
  const [confirm, confirmDialog] = useConfirm()
  const params = useParams();
  const { isAdmin, isEvaluator, user, orgType } = useAuth();
  // Own-organization mode (an organization account): the organization comes from the signed-in account, not the
  // URL. The organization manages members, equipment and officers itself; the staff-only controls (Back,
  // Activate Account, Set as main, End Term Early) stay hidden.
  const type = own ? (orgType === "FISHERFOLK_ORG" ? "fisherfolk" : "farmers") : params.type;
  const id = own ? user?.linked_record?.id : params.id;
  const isStaff = isAdmin || isEvaluator;
  const canManage = isStaff || own;
  const { showToast } = useToast();

  // Both organization types carry an equipment inventory: the backend has
  // Add/Remove equipment endpoints and a serializer for each, and
  // AddEquipmentModal's per-type lists mirror each model's choices.
  // An organization account's loans, loaded below; the Borrowed tab shows how many requests are waiting.
  const [loans, setLoans] = useState([]);
  const sectionTabs = own
    ? [
        { value: "members", label: "Members" },
        { value: "equipment", label: "Equipment" },
        { value: "borrowed", label: openRequestCount(loans) > 0 ? `Borrowed (${openRequestCount(loans)})` : "Borrowed" },
        { value: "borrowed-history", label: "Borrowed History" },
        { value: "officers", label: "Officers" },
        { value: "confirmed", label: "Earlier Confirmations" },
      ]
    : [
        { value: "members", label: "Members" },
        { value: "equipment", label: "Equipment Inventory" },
        { value: "confirmed", label: "Earlier Confirmations" },
      ];

  const [organization, setOrganization] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchParams] = useSearchParams();
  // An organization account can open straight onto a tab (the bell links to ?tab=borrowed, the Home shortcuts to the others).
  const [activeSection, setActiveSection] = useKeptState('organization.tab', 
    own && ["members", "equipment", "borrowed", "borrowed-history", "officers", "confirmed"].includes(searchParams.get("tab")) ? searchParams.get("tab") : "members",
  );
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAddEquipment, setShowAddEquipment] = useState(false);
  // The Borrowed tab's "Lend equipment" form: several members who borrowed one equipment, recorded together.
  const [showLendMany, setShowLendMany] = useState(false);
  const [showImportMembers, setShowImportMembers] = useState(false);
  const [showImportEquipment, setShowImportEquipment] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [confirmRemoveEquipment, setConfirmRemoveEquipment] = useState(null);
  // The equipment action in progress: { kind: "condition" | "repair" | "lend" | "history", line }.
  const [equipAction, setEquipAction] = useState(null);
  const [endTermOfficer, setEndTermOfficer] = useState(null);
  const [showAssignOfficer, setShowAssignOfficer] = useState(false);
  const [showOfficerHistory, setShowOfficerHistory] = useState(false);

  const typeLabel = type === "farmers" ? "Farmers" : "Fisherfolk";
  const themeColor = type === "farmers" ? "#1B4D2E" : FISH_BLUE;
  const themeBg = type === "farmers" ? "#EBF5EE" : "#EAF1F5";
  const memberIdLabel = "RSBSA Number";
  const memberIdField =
    type === "farmers" ? "farmer_rsbsa_number" : "fisherfolk_rsbsa_number";
  const memberNameField =
    type === "farmers" ? "farmer_full_name" : "fisherfolk_full_name";

  // The spinner covers the first load and a switch to another organization. A refresh after an action keeps the page
  // on screen, so the tab you are working in (and which rows you had open) is not thrown away.
  const loadedFor = useRef("");
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const key = `${type}:${id}`;
      if (loadedFor.current !== key) setIsLoading(true);
      setError("");
      try {
        const response = await api.get(`/organizations/${type}/${id}/`);
        if (!cancelled) { setOrganization(response.data); loadedFor.current = key; }
      } catch {
        if (!cancelled) setError("Unable to load organization details.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [type, id, refreshKey]);

  // Batch (Phase B): explicit "make this the main organization" override —
  // low-risk/reversible (just re-run on a different membership), so no
  // confirmation dialog, matching how lightweight the action actually is.
  const handleSetMain = async (memberId) => {
    if (!(await confirm({
      title: 'Make this the main organization of this member?',
    }))) return
    try {
      await api.post(`/organizations/${type}/${id}/members/${memberId}/set-main/`);
      showToast("Main organization updated.", "success");
      setRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(err.response?.data?.detail || "Unable to update main organization.", "error");
    }
  };

  const handleRemoveEquipment = async (equipId) => {
    try {
      await api.delete(`/organizations/${type}/equipment/${equipId}/`);
      showToast("Equipment removed.", "success");
      setRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(apiMessage(err, "Unable to remove equipment."), "error");
    } finally {
      setConfirmRemoveEquipment(null);
    }
  };

  // An organization account also loads its loans (for the Borrowed tab and the count of open requests).
  useEffect(() => {
    if (!own) return undefined;
    let cancelled = false;
    api.get(`/organizations/${type}/${id}/equipment-loans/`)
      .then((r) => { if (!cancelled) setLoans(r.data); })
      .catch(() => { if (!cancelled) setLoans([]); });
    return () => { cancelled = true; };
  }, [own, type, id, refreshKey]);

  const handleMemberAdded = () => setRefreshKey((k) => k + 1);
  const handleEquipmentAdded = () => setRefreshKey((k) => k + 1);
  const handleOfficerAssigned = () => setRefreshKey((k) => k + 1);

  // Own-organization mode shows short lists (just the name on each row, details on tap) with a search and filters.
  const choices = (items, key) => filterOptions(items, key).map((value) => ({ value, label: value }));
  const memberItems = (organization?.members || []).map((m) => {
    return {
      id: m.id,
      name: m[memberNameField],
      attrs: { position: m.position || "Member", main: m.is_main ? "Main" : "Other" },
      details: [
        { label: memberIdLabel, value: m[memberIdField] || "—" },
        { label: "Position", value: <StatusPill tone={positionTone(m.position)}>{m.position}</StatusPill> },
        { label: "Date joined", value: formatDate(m.date_joined) },
        { label: "Main organization", value: m.is_main ? "Yes" : "No" },
      ],
    };
  });
  const memberFilters = [
    { key: "position", label: "Position", allLabel: "All positions", options: choices(memberItems, "position") },
    { key: "main", label: "Main organization", allLabel: "Main or not", options: memberItems.some((i) => i.attrs.main === "Main") ? [{ value: "Main", label: "Main organization only" }] : [] },
  ];
  // One entry per kind of equipment; tapping it drops down its conditions one by one, each with its own details and actions.
  const equipmentItems = groupEquipment(organization?.equipment || []).map((group) => ({
    id: group.id,
    name: group.label,
    subtitle: group.summary + (group.onLoan ? ` \u00b7 ${group.onLoan} on loan` : ""),
    attrs: { condition: group.conditions, availability: availabilityOf(group) },
    renderBody: ({ close }) => (
      <EquipmentGroupBody
        group={group}
        onAction={(kind, line) => { close(); setEquipAction({ kind, line }); }}
        onRemove={(line) => { close(); setConfirmRemoveEquipment(line.id); }}
      />
    ),
  }));
  const personField = type === "farmers" ? "farmer" : "fisherfolk";
  const lendableMembers = (organization?.members || [])
    .filter((m) => m.is_active !== false)
    .map((m) => ({ id: m[personField], name: m[memberNameField] }));
  const equipmentFilters = [
    { key: "condition", label: "Condition", allLabel: "All conditions", options: choices(equipmentItems, "condition") },
    // Whether any unit can be lent right now (units that are all out on loan, or not in Good condition, are not available).
    { key: "availability", label: "Availability", allLabel: "All units", options: choices(equipmentItems, "availability") },
  ];
  const officerItems = (organization?.officers || []).map((o) => ({
    id: o.id,
    name: o.full_name,
    subtitle: o.is_member === false ? `${o.position} · Not a member` : o.position,
    attrs: { position: o.position },
    details: [
      { label: "Position", value: o.position },
      { label: "Member of this organization", value: o.is_member === false ? <StatusPill tone="amber">Not a member — cannot receive assistance</StatusPill> : "Yes" },
      { label: "Term start", value: formatDate(o.term_start_date) },
      { label: "Term end", value: formatDate(o.term_end_date) },
    ],
    actions: [{ key: "end-term", label: "End term early", icon: UserX, tone: "danger", onClick: () => setEndTermOfficer({ id: o.id, position: o.position, name: o.full_name }) }],
  }));
  const officerFilters = [{ key: "position", label: "Position", allLabel: "All positions", options: choices(officerItems, "position") }];

  // The body of one section (Members, Equipment, Borrowed, Borrowed History, Confirmed, Officers) and the Import / Add buttons that go with it. An
  // organization's own page shows them under its tabs; the staff view shows them in the window of a View card.
  const renderBody = (section) => (
    <>
              {/* Members tab — Batch (Phase B): both domains are real join
                  rows now (organization.members, from
                  Farmers/FisherfolkOrganizationMemberSerializer), so this is
                  one shared table shape instead of two near-duplicates. */}
              {section === "members" &&
                (organization.members.length === 0 ? (
                  <p className="rounded-lg bg-[#F5F7F5] px-4 py-3 text-[13px] text-[#7A8E7A]">
                    No members recorded.
                  </p>
                ) : own ? (
                  <OrgCompactList items={memberItems} filters={memberFilters} searchPlaceholder="Search name..." emptyText="No members recorded." />
                ) : (
                  <div className="overflow-hidden rounded-xl border border-[#E2E8E2]">
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left max-md:block">
                        <thead className="max-md:hidden">
                          <tr className="bg-[#1B4D2E]">
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Full Name</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">{memberIdLabel}</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Position</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Date Joined</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Main</th>
                          </tr>
                        </thead>
                        <tbody className="max-md:block">
                          {organization.members.map((m) => (
                            <tr key={m.id} className="border-b border-[#F0F4F0] hover:bg-[#F9FAF9] transition-colors max-md:block max-md:px-3 max-md:py-2">
                              <td data-label="Full name" className="px-4 py-[13px] text-[13px] font-medium text-[#1A2B1A] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {m[memberNameField]}
                              </td>
                              <td data-label={memberIdLabel} className="px-4 py-[13px] text-[13px] text-[#4A5E4A] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {m[memberIdField]}
                              </td>
                              <td data-label="Position" className="px-4 py-[13px] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                <StatusPill tone={positionTone(m.position)}>
                                  {m.position}
                                </StatusPill>
                              </td>
                              <td data-label="Date joined" className="px-4 py-[13px] text-[13px] text-[#4A5E4A] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {formatDate(m.date_joined)}
                              </td>
                              <td data-label="Main" className="px-4 py-[13px] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {m.is_main ? (
                                  <StatusPill tone="green">Main</StatusPill>
                                ) : isStaff ? (
                                  <button
                                    type="button"
                                    onClick={() => handleSetMain(m.id)}
                                    className="text-[12px] font-medium text-[#7A8E7A] hover:text-[#1B4D2E] transition-colors underline decoration-dotted underline-offset-2 max-md:min-h-[36px]"
                                  >
                                    Set as main
                                  </button>
                                ) : (
                                  <span className="text-[12px] text-[#A8BCA8]">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}

              {/* Equipment tab */}
              {section === "equipment" &&
                (organization.equipment.length === 0 ? (
                  <p className="rounded-lg bg-[#F5F7F5] px-4 py-3 text-[13px] text-[#7A8E7A]">
                    No equipment recorded.
                  </p>
                ) : own ? (
                  <OrgCompactList items={equipmentItems} filters={equipmentFilters} searchPlaceholder="Search name..." emptyText="No equipment recorded." />
                ) : (
                  <div className="overflow-hidden rounded-xl border border-[#E2E8E2]">
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left max-md:block">
                        <thead className="max-md:hidden">
                          <tr className="bg-[#1B4D2E]">
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Equipment</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Qty</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Condition</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Acquired</th>
                            <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Remarks</th>
                            {canManage && (
                              <th className="px-4 py-[11px] text-[11px] font-semibold uppercase tracking-wider text-white">Action</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="max-md:block">
                          {organization.equipment.map((eq) => (
                            <tr key={eq.id} className="border-b border-[#F0F4F0] hover:bg-[#F9FAF9] transition-colors max-md:block max-md:px-3 max-md:py-2">
                              <td data-label="Equipment" className="px-4 py-[13px] text-[13px] font-medium text-[#1A2B1A] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {eq.equipment_name === "Other" &&
                                eq.equipment_name_other
                                  ? eq.equipment_name_other
                                  : eq.equipment_name}
                              </td>
                              <td data-label="Qty" className="px-4 py-[13px] text-[13px] text-[#4A5E4A] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {eq.quantity}
                                {eq.on_loan ? ` (${eq.on_loan} on loan)` : ""}
                              </td>
                              <td data-label="Condition" className="px-4 py-[13px] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                <StatusPill tone={conditionTone(eq.condition)}>
                                  {eq.condition}
                                </StatusPill>
                              </td>
                              <td data-label="Acquired" className="px-4 py-[13px] text-[13px] text-[#4A5E4A] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {formatDate(eq.acquisition_date)}
                              </td>
                              <td data-label="Remarks" className="px-4 py-[13px] text-[13px] text-[#4A5E4A] max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">
                                {eq.remarks || "—"}
                              </td>
                              {canManage && (
                                <td className="px-4 py-[13px] max-md:block max-md:w-full max-md:px-0 max-md:py-1">
                                  <Button
                                    className="!text-rose-600"
                                    icon={Trash2}
                                    onClick={() =>
                                      setConfirmRemoveEquipment(eq.id)
                                    }
                                    size="sm"
                                    type="button"
                                    variant="ghost"
                                  >
                                    Remove
                                  </Button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}

              {own && section === "borrowed" && (
                <BorrowedPanel type={type} loans={loans} onChanged={() => setRefreshKey((k) => k + 1)} />
              )}

              {/* Everything that was lent and came back, on its own page: the Borrowed tab keeps only what is still out */}
              {own && section === "borrowed-history" && <ReturnedTable loans={splitLoans(loans).returned} />}

              {/* What it confirmed for its members while receipt had to be confirmed (history only) */}
              {section === "confirmed" && (
                <ConfirmedForMembersPanel type={type} organizationId={organization.id} organizationName={organization.name} />
              )}

              {/* Officers tab (an organization's own page) */}
              {own && section === "officers" &&
                (organization.officers.length === 0 ? (
                  <p className="rounded-lg bg-[#F5F7F5] px-4 py-3 text-[13px] text-[#7A8E7A]">
                    No officers assigned yet.
                  </p>
                ) : (
                  <OrgCompactList items={officerItems} filters={officerFilters} searchPlaceholder="Search name..." emptyText="No officers assigned yet." />
                ))}
    </>
  );

  const renderActions = (section) => canManage &&
                  (section === "members" ? (
                    <div className={ACTION_ROW}>
                      <button
                        className={BTN_OUTLINE}
                        onClick={() => setShowImportMembers(true)}
                      >
                        <Upload size={15} />
                        Import<span className="hidden sm:inline"> Members</span>
                      </button>
                      <button
                        className={BTN_SOLID}
                        onClick={() => setShowAddMember(true)}
                      >
                        <Plus size={15} />
                        Add Member
                      </button>
                    </div>
                  ) : own && section === "borrowed" ? (
                    <div className={ACTION_ROW}>
                      <button className={`${BTN_SOLID} col-span-2`} onClick={() => setShowLendMany(true)} type="button">
                        <HandHelping size={15} />
                        Lend equipment
                      </button>
                    </div>
                  ) : section === "confirmed" || section === "borrowed-history" ? null : own && section === "officers" ? (
                    <div className={ACTION_ROW}>
                      <button className={BTN_OUTLINE} onClick={() => setShowOfficerHistory(true)} type="button">
                        Officer History
                      </button>
                      <button
                        className={BTN_SOLID}
                        onClick={() => setShowAssignOfficer(true)}
                      >
                        <UserCog size={15} />
                        Assign Officer
                      </button>
                    </div>
                  ) : (
                    <div className={ACTION_ROW}>
                      <button
                        className={BTN_OUTLINE}
                        onClick={() => setShowImportEquipment(true)}
                      >
                        <Upload size={15} />
                        Import<span className="hidden sm:inline"> Equipment</span>
                      </button>
                      <button
                        className={BTN_SOLID}
                        onClick={() => setShowAddEquipment(true)}
                      >
                        <Plus size={15} />
                        Add Equipment
                      </button>
                    </div>
                  ));

  const officersBody = !organization ? null : (
    <>
      <div className="mb-3 flex justify-end">
                  <div className={ACTION_ROW}>
                    <button className={BTN_OUTLINE} onClick={() => setShowOfficerHistory(true)} type="button">
                      Officer History
                    </button>
                    {canManage && (
                      <button
                        className={BTN_SOLID}
                        onClick={() => setShowAssignOfficer(true)}
                      >
                        <UserCog size={15} />
                        Assign Officer
                      </button>
                    )}
                  </div>
      </div>
                {organization.officers.length === 0 ? (
                  <p className="rounded-lg bg-[#F5F7F5] px-4 py-3 text-[13px] text-[#7A8E7A]">
                    No officers assigned yet.
                  </p>
                ) : (
                  <div className="rounded-xl border border-[#E2E8E2] overflow-hidden overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-[#1B4D2E]">
                          <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Position</th>
                          <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Name</th>
                          <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Term Start</th>
                          <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Term End</th>
                          {isStaff && (
                            <th className="px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-wider text-white">Action</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {organization.officers.map((officer) => (
                          <tr key={officer.id} className="border-t border-[#F0F4F0] hover:bg-[#F5F7F5]">
                            <td className="px-4 py-3 text-[12px] font-semibold text-[#4A5E4A]">{officer.position}</td>
                            <td className="px-4 py-3 text-[13px] text-[#1A2B1A]">
                              {officer.full_name}
                              {officer.is_member === false && <span className="ml-2 align-middle"><StatusPill tone="amber">Not a member</StatusPill></span>}
                            </td>
                            <td className="px-4 py-3 text-[13px] text-[#4A5E4A]">{formatDate(officer.term_start_date)}</td>
                            <td className="px-4 py-3 text-[13px] text-[#4A5E4A]">{formatDate(officer.term_end_date)}</td>
                            {isStaff && (
                              <td className="px-4 py-3">
                                <Button
                                  className="!text-rose-600"
                                  icon={Trash2}
                                  onClick={() => setEndTermOfficer({ id: officer.id, position: officer.position, name: officer.full_name })}
                                  size="sm"
                                  type="button"
                                  variant="ghost"
                                >
                                  End Term Early
                                </Button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
    </>
  );

  return (
    <PageLayout
      title={own ? "My Organization" : `${typeLabel} Organization Details`}
      subtitle={own ? "Your organization's members, equipment and officers." : "View members, equipment, and organization information"}
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-lg bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-700">
            {error}
          </div>
        )}

        {isLoading && (
          <div className="flex min-h-56 items-center justify-center rounded-xl border border-[#E2E8E2] bg-white">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#E2E8E2] border-t-[#1B4D2E]" />
          </div>
        )}

        {!isLoading && organization && (
          <>
            {/* The hero and the information cards (staff view only: an organization sees these on My Profile) */}
            {!own && (
              <>
                <ProfileHero
                  label={`${typeLabel} Organization`}
                  labelIcon={Building2}
                  ariaLabel="Organization profile"
                  accent={themeColor}
                  avatar={<AvatarBox avatarKey={type === "fisherfolk" ? "coop-fish" : "coop-farm"} />}
                  name={organization.name}
                  idLabel="Registration No."
                  idValue={organization.registration_number}
                  meta={[
                    { icon: MapPin, text: addressText(organization) },
                    { icon: CalendarDays, text: organization.date_registered ? `Registered ${formatDate(organization.date_registered)}` : "" },
                    { icon: Landmark, text: agencyLabel(organization.registration_agency) },
                  ]}
                  actions={isStaff && (
                    <ActivateCitizenAccountButton
                      citizenAccount={organization.citizen_account}
                      personLabel={organization.name}
                      onActivated={() => setRefreshKey((k) => k + 1)}
                      iconOnly
                    />
                  )}
                />

                <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
                  {/* The banner above already shows the registration number, agency, date registered and address, so they are not repeated here. */}
                  <InfoCard icon={Landmark} title="Organization Details" accent={themeColor} soft={themeBg}>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-5">
                      <FieldItem icon={CalendarDays} label="Date Organized" value={formatDate(organization.date_organized)} />
                      <FieldItem icon={CalendarDays} label="Added to System" value={formatDate(organization.date_created)} />
                      {/* Farmers Organizations only, and no create/edit/import path fills them: shown only when a value exists. */}
                      {organization.dole_registration_number && <FieldItem label="DOLE Registration No." value={organization.dole_registration_number} />}
                      {organization.bir_number && <FieldItem label="BIR Number" value={organization.bir_number} />}
                    </div>
                  </InfoCard>

                  <InfoCard icon={Phone} title="Contact" accent={themeColor} soft={themeBg}>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-5">
                      <FieldItem icon={UserRound} label="Contact Person" value={organization.contact_person} />
                      <FieldItem icon={Phone} label="Contact Number" value={organization.contact_number} />
                      <FieldItem icon={Mail} label="Email" value={organization.citizen_account?.email || organization.email_address} />
                    </div>
                  </InfoCard>
                </div>
              </>
            )}

            {own ? (
              <div className="bg-white border border-[#E2E8E2] rounded-xl p-4 sm:p-6">
                <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <Tabs
                    activeTab={activeSection}
                    tabs={sectionTabs}
                    onChange={setActiveSection}
                  />
                  {renderActions(activeSection)}
                </div>
                {renderBody(activeSection)}
              </div>
            ) : (
              <>
                <SectionTitle icon={Building2} accent={themeColor}>Organization Records</SectionTitle>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <ViewSection
                    icon={UserRound} title="Members" count={organization.members.length} noun="member" accent={themeColor} soft={themeBg}
                    subtitle="Everyone in this organization. Set as main marks the organization a person belongs to first."
                  >
                    {canManage && <div className="mb-3 flex justify-end">{renderActions("members")}</div>}
                    {renderBody("members")}
                  </ViewSection>
                  <ViewSection
                    icon={Package} title="Equipment Inventory" count={organization.equipment.length} noun="equipment line" accent={themeColor} soft={themeBg}
                    subtitle="What the organization owns, its condition and what is on loan."
                  >
                    {canManage && <div className="mb-3 flex justify-end">{renderActions("equipment")}</div>}
                    {renderBody("equipment")}
                  </ViewSection>
                  <ViewSection
                    icon={HandHelping} title="Earlier Confirmations" summary="From before confirming was removed" accent={themeColor} soft={themeBg}
                    subtitle="What this organization confirmed for its members while receipt had to be confirmed."
                  >
                    {renderBody("confirmed")}
                  </ViewSection>
                  <ViewSection
                    icon={UserCog} title="Officers" count={(organization.officers || []).length} noun="officer" accent={themeColor} soft={themeBg}
                    subtitle="The current officers and their terms."
                  >
                    {officersBody}
                  </ViewSection>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {showAddMember && (
        <AddMemberModal
          type={type}
          organizationId={id}
          organizationName={organization.name}
          own={own}
          held={heldPositions(organization.officers || [], (organization.members || []).filter((m) => m.is_active !== false))}
          onClose={() => setShowAddMember(false)}
          onSuccess={handleMemberAdded}
        />
      )}

      {showImportMembers && (
        <ImportFileModal
          title="Import Members"
          subtitle={`Add already-registered ${type === "farmers" ? "farmers" : "fisherfolk"} to ${organization.name} from a spreadsheet.`}
          importUrl={`/organizations/${type}/${id}/members/import/`}
          templateUrl={`/organizations/${type}/${id}/members/import/template/`}
          templateFilename={`${type}_organization_members_import_template.xlsx`}
          undoType={`${type}_org_members`}
          onClose={() => setShowImportMembers(false)}
          onImported={handleMemberAdded}
        />
      )}

      {showImportEquipment && (
        <ImportFileModal
          title="Import Equipment"
          subtitle={`Add equipment to ${organization.name} from a spreadsheet.`}
          importUrl={`/organizations/${type}/${id}/equipment/import/`}
          templateUrl={`/organizations/${type}/${id}/equipment/import/template/`}
          templateFilename={`${type}_organization_equipment_import_template.xlsx`}
          undoType={`${type}_org_equipment`}
          onClose={() => setShowImportEquipment(false)}
          onImported={handleEquipmentAdded}
        />
      )}

      {showAddEquipment && (
        <AddEquipmentModal
          type={type}
          organizationId={id}
          onClose={() => setShowAddEquipment(false)}
          onSuccess={handleEquipmentAdded}
        />
      )}

      {showAssignOfficer && organization && (
        <AssignOfficerModal
          type={type}
          organizationId={id}
          existingOfficers={organization.officers || []}
          members={(organization.members || []).filter((m) => m.is_active !== false)}
          own={own}
          onClose={() => setShowAssignOfficer(false)}
          onSuccess={handleOfficerAssigned}
        />
      )}

      {showLendMany && (
        <LendEquipmentForm type={type} organizationId={organization.id} lines={organization?.equipment || []} members={lendableMembers} onClose={() => setShowLendMany(false)}
          onDone={() => { setShowLendMany(false); setRefreshKey((k) => k + 1); }} />
      )}
      {equipAction?.kind === "condition" && (
        <ChangeConditionDialog line={equipAction.line} type={type} onClose={() => setEquipAction(null)}
          onDone={() => { setEquipAction(null); setRefreshKey((k) => k + 1); }} />
      )}
      {equipAction?.kind === "repair" && (
        <RepairDialog line={equipAction.line} type={type} onClose={() => setEquipAction(null)}
          onDone={() => { setEquipAction(null); setRefreshKey((k) => k + 1); }} />
      )}
      {equipAction?.kind === "lend" && (
        <LendDialog line={equipAction.line} type={type} members={lendableMembers} onClose={() => setEquipAction(null)}
          onDone={() => { setEquipAction(null); setRefreshKey((k) => k + 1); }} />
      )}
      {equipAction?.kind === "history" && (
        <EquipmentHistoryDialog line={equipAction.line} type={type} onClose={() => setEquipAction(null)} />
      )}
      {confirmRemoveEquipment && (
        <ConfirmDialog
          title="Remove Equipment"
          message="Are you sure you want to remove this equipment record?"
          confirmLabel="Remove"
          danger
          onConfirm={() => handleRemoveEquipment(confirmRemoveEquipment)}
          onCancel={() => setConfirmRemoveEquipment(null)}
        />
      )}

      {endTermOfficer && (
        <EndTermModal
          type={type}
          officer={endTermOfficer}
          onClose={() => setEndTermOfficer(null)}
          onSuccess={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {showOfficerHistory && (
        <OfficerHistoryModal
          history={organization?.officer_history || []}
          onClose={() => setShowOfficerHistory(false)}
        />
      )}
      {confirmDialog}
    </PageLayout>
  );
}

export default OrganizationDetailPage;
