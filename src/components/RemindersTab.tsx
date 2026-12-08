import { useState } from "react";
import { triggerCustomBreak, triggerTestBreak } from "../lib/bridge";
import type { AppConfig, BuiltinReminderKind, CustomReminderConfig, EngineSnapshot, PopupStyle, ReminderConfig } from "../types";
import { BellIcon, CheckIcon, CUSTOM_ICON_OPTIONS, EditIcon, PlayIcon, PlusIcon, ReminderGlyph, TrashIcon, VolumeIcon } from "./Icons";

interface RemindersTabProps {
  draft: AppConfig;
  onApplyConfig: (next: AppConfig) => Promise<void>;
  onSnapshot: (next: EngineSnapshot) => void;
}

interface CustomDraftForm {
  title: string;
  tip: string;
  icon: string;
  intervalMinutes: number;
  breakSeconds: number;
  popupStyle: PopupStyle;
  soundEnabled: boolean;
}

const BUILTIN_META: Array<{ kind: BuiltinReminderKind; label: string; icon: string; subtitle: string }> = [
  { kind: "blink", label: "Blink & Eyes", icon: "eye", subtitle: "20-20-20 focus reset" },
  { kind: "posture", label: "Stand & Back", icon: "posture", subtitle: "Guided posture stretch" },
  { kind: "water", label: "Drink Water", icon: "water", subtitle: "Hydration nudge" },
];

const MAX_CUSTOM_REMINDERS = 12;

const EMPTY_FORM: CustomDraftForm = {
  title: "",
  tip: "",
  icon: "bell",
  intervalMinutes: 30,
  breakSeconds: 20,
  popupStyle: "corner",
  soundEnabled: true,
};

function createReminderId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `custom-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `custom-${Date.now().toString(36)}`;
}

const clampInterval = (v: number) => Math.max(1, Math.min(240, Math.round(v || 1)));
const clampBreak = (v: number) => Math.max(5, Math.min(900, Math.round(v || 5)));

function ReminderFieldsGrid({
  values,
  onChange,
  chimeLabel = false,
}: {
  values: Pick<ReminderConfig, "intervalMinutes" | "breakSeconds" | "popupStyle" | "soundEnabled">;
  onChange: (patch: Partial<ReminderConfig>) => void;
  chimeLabel?: boolean;
}) {
  return (
    <div className="row-fields">
      <label className="field">
        <span>Interval (m)</span>
        <input
          type="number"
          min={1}
          max={240}
          className="input-num"
          value={values.intervalMinutes}
          onChange={(e) => onChange({ intervalMinutes: clampInterval(Number(e.target.value)) })}
        />
      </label>
      <label className="field">
        <span>Break (s)</span>
        <input
          type="number"
          min={5}
          max={900}
          className="input-num"
          value={values.breakSeconds}
          onChange={(e) => onChange({ breakSeconds: clampBreak(Number(e.target.value)) })}
        />
      </label>
      <label className="field">
        <span>Style</span>
        <select
          className="input-select"
          value={values.popupStyle}
          onChange={(e) => onChange({ popupStyle: e.target.value as PopupStyle })}
        >
          <option value="overlay">Overlay</option>
          <option value="corner">Corner</option>
        </select>
      </label>
      <label className="field-check" title="Play chime">
        <input type="checkbox" checked={values.soundEnabled} onChange={(e) => onChange({ soundEnabled: e.target.checked })} />
        {chimeLabel ? <span>Chime</span> : <VolumeIcon size={15} />}
      </label>
    </div>
  );
}

function CustomFormBody({
  form,
  onChange,
  chimeLabel = false,
  autoFocusTitle = false,
}: {
  form: CustomDraftForm;
  onChange: (next: CustomDraftForm) => void;
  chimeLabel?: boolean;
  autoFocusTitle?: boolean;
}) {
  return (
    <>
      <label className="field">
        <span>Title</span>
        <input
          type="text"
          className="input-text"
          maxLength={48}
          placeholder="e.g. Wrist & Forearm Stretch"
          autoFocus={autoFocusTitle}
          value={form.title}
          onChange={(e) => onChange({ ...form, title: e.target.value })}
        />
      </label>
      <label className="field">
        <span>Prompt tip</span>
        <input
          type="text"
          className="input-text"
          maxLength={140}
          placeholder="e.g. Shake out your hands and extend wrists gently."
          value={form.tip}
          onChange={(e) => onChange({ ...form, tip: e.target.value })}
        />
      </label>
      <div className="field">
        <span>Icon</span>
        <div className="icon-picker-row" role="group" aria-label="Icon">
          {CUSTOM_ICON_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              className={`icon-pick-btn ${form.icon === opt.id ? "is-selected" : ""}`}
              onClick={() => onChange({ ...form, icon: opt.id })}
            >
              <ReminderGlyph icon={opt.id} size={16} />
            </button>
          ))}
        </div>
      </div>
      <ReminderFieldsGrid values={form} chimeLabel={chimeLabel} onChange={(patch) => onChange({ ...form, ...patch })} />
    </>
  );
}

export function RemindersTab({ draft, onApplyConfig, onSnapshot }: RemindersTabProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [newForm, setNewForm] = useState<CustomDraftForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<CustomDraftForm>(EMPTY_FORM);

  const updateBuiltin = (kind: BuiltinReminderKind, patch: Partial<ReminderConfig>) => {
    void onApplyConfig({ ...draft, [kind]: { ...draft[kind], ...patch } });
  };

  const normalizeForm = (form: CustomDraftForm, id: string, enabled: boolean): CustomReminderConfig => ({
    id,
    title: form.title.trim() || "Custom Break",
    tip: form.tip.trim(),
    icon: form.icon || "bell",
    enabled,
    intervalMinutes: clampInterval(form.intervalMinutes),
    breakSeconds: clampBreak(form.breakSeconds),
    popupStyle: form.popupStyle,
    soundEnabled: form.soundEnabled,
  });

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.customReminders.length >= MAX_CUSTOM_REMINDERS) return;
    void onApplyConfig({ ...draft, customReminders: [...draft.customReminders, normalizeForm(newForm, createReminderId(), true)] });
    setNewForm(EMPTY_FORM);
    setShowAddModal(false);
  };

  const startInlineEdit = (item: CustomReminderConfig) => {
    setEditingId(item.id);
    setEditForm({
      title: item.title,
      tip: item.tip,
      icon: item.icon || "bell",
      intervalMinutes: item.intervalMinutes,
      breakSeconds: item.breakSeconds,
      popupStyle: item.popupStyle,
      soundEnabled: item.soundEnabled,
    });
  };

  const saveInlineEdit = (item: CustomReminderConfig) => {
    void onApplyConfig({
      ...draft,
      customReminders: draft.customReminders.map((r) => (r.id === item.id ? normalizeForm(editForm, item.id, item.enabled) : r)),
    });
    setEditingId(null);
  };

  const toggleCustom = (id: string, enabled: boolean) => {
    void onApplyConfig({
      ...draft,
      customReminders: draft.customReminders.map((r) => (r.id === id ? { ...r, enabled } : r)),
    });
  };

  const deleteCustom = (id: string) => {
    if (editingId === id) setEditingId(null);
    void onApplyConfig({ ...draft, customReminders: draft.customReminders.filter((r) => r.id !== id) });
  };

  const atLimit = draft.customReminders.length >= MAX_CUSTOM_REMINDERS;

  return (
    <div className="tab-stack">
      <section className="section-block">
        <div className="section-head">
          <h2>Built-in Reminders</h2>
          <span className="muted-caption">Core eye, posture, and hydration cadence</span>
        </div>
        <div className="reminders-grid">
          {BUILTIN_META.map(({ kind, label, icon, subtitle }) => {
            const cfg = draft[kind];
            return (
              <article key={kind} className="panel reminder-config-card">
                <div className="reminder-card-head">
                  <div className="card-identity">
                    <span className="icon-badge is-accent"><ReminderGlyph icon={icon} size={18} /></span>
                    <div className="card-titles">
                      <strong>{label}</strong>
                      <span className="muted-caption">{subtitle}</span>
                    </div>
                  </div>
                  <div className="card-actions-inline">
                    <button type="button" className="icon-link-btn" onClick={async () => onSnapshot(await triggerTestBreak(kind))}>
                      <PlayIcon size={13} />
                      <span>Preview</span>
                    </button>
                    <label className="toggle" title={`Toggle ${label}`}>
                      <input type="checkbox" checked={cfg.enabled} onChange={(e) => updateBuiltin(kind, { enabled: e.target.checked })} />
                      <span className="toggle-track" />
                    </label>
                  </div>
                </div>
                <ReminderFieldsGrid values={cfg} onChange={(patch) => updateBuiltin(kind, patch)} />
              </article>
            );
          })}
        </div>
      </section>

      <section className="section-block">
        <div className="section-head">
          <div className="section-head-title">
            <h2>Custom Reminders</h2>
            <span className="muted-caption">{draft.customReminders.length} / {MAX_CUSTOM_REMINDERS} configured</span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={atLimit}
            onClick={() => { setNewForm(EMPTY_FORM); setShowAddModal(true); }}
          >
            <PlusIcon size={15} />
            <span>{atLimit ? "Limit Reached" : "Add Reminder"}</span>
          </button>
        </div>

        {draft.customReminders.length === 0 ? (
          <div className="panel empty-state-card">
            <span className="icon-badge"><BellIcon size={18} /></span>
            <div>
              <strong>No custom reminders yet</strong>
              <p className="muted-caption">Add reminders for breathing, jaw relaxation, wrist stretches, or medication.</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddModal(true)}>
              <PlusIcon size={14} />
              <span>Create First Reminder</span>
            </button>
          </div>
        ) : (
          <div className="reminders-grid">
            {draft.customReminders.map((item) => (
              <article key={item.id} className={`panel reminder-config-card ${!item.enabled ? "is-disabled" : ""}`}>
                {editingId === item.id ? (
                  <div className="inline-edit-form">
                    <div className="inline-edit-row">
                      <strong className="muted-caption">Edit Reminder</strong>
                      <div className="inline-edit-actions">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => saveInlineEdit(item)}>
                          <CheckIcon size={14} />
                          <span>Save</span>
                        </button>
                        <button type="button" className="btn btn-text btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                      </div>
                    </div>
                    <CustomFormBody form={editForm} onChange={setEditForm} />
                  </div>
                ) : (
                  <>
                    <div className="reminder-card-head">
                      <div className="card-identity">
                        <span className="icon-badge is-accent"><ReminderGlyph icon={item.icon} size={18} /></span>
                        <div className="card-titles">
                          <strong>{item.title}</strong>
                          <span className="muted-caption">Every {item.intervalMinutes}m · {item.breakSeconds}s · {item.popupStyle}</span>
                        </div>
                      </div>
                      <label className="toggle" title={`Toggle ${item.title}`}>
                        <input type="checkbox" checked={item.enabled} onChange={(e) => toggleCustom(item.id, e.target.checked)} />
                        <span className="toggle-track" />
                      </label>
                    </div>
                    <p className="custom-tip-text">{item.tip || "No custom prompt tip set."}</p>
                    <div className="custom-card-foot">
                      <span className="muted-caption">{item.soundEnabled ? "Chime on" : "Silent"}</span>
                      <div className="card-actions-inline">
                        <button type="button" className="icon-link-btn" onClick={async () => onSnapshot(await triggerCustomBreak(item.id))}>
                          <PlayIcon size={13} />
                          <span>Preview</span>
                        </button>
                        <button type="button" className="icon-btn" title="Edit reminder" aria-label={`Edit ${item.title}`} onClick={() => startInlineEdit(item)}>
                          <EditIcon size={15} />
                        </button>
                        <button type="button" className="icon-btn is-danger" title="Delete reminder" aria-label={`Delete ${item.title}`} onClick={() => deleteCustom(item.id)}>
                          <TrashIcon size={15} />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {showAddModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-reminder-title"
          onClick={(e) => { if (e.target === e.currentTarget) setShowAddModal(false); }}
        >
          <form className="panel modal-card" onSubmit={handleCreateCustom}>
            <div className="modal-head">
              <h2 id="add-reminder-title">Add Custom Reminder</h2>
              <button type="button" className="popup-close" aria-label="Close" onClick={() => setShowAddModal(false)}>×</button>
            </div>
            <CustomFormBody form={newForm} onChange={setNewForm} chimeLabel autoFocusTitle />
            <div className="modal-actions">
              <button type="button" className="btn btn-text" onClick={() => setShowAddModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">
                <PlusIcon size={15} />
                <span>Create Reminder</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
