import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useOutletContext } from "react-router";
import { ROLE_HINTS, ROLE_LABELS, canManage, type InviteEmailStatus, type Member, type Role, type TripDetail } from "../../../shared/types";
import { api } from "../../lib/api";
import { useMe } from "../../lib/useMe";
import { Field, FormError, Loading, ErrorState, RoleStamp } from "../../components/ui";
import { PartPicker, PartStamps } from "./parts";

const ROLES: Role[] = ["owner", "participant", "follower"];

function InviteForm({ trip }: { trip: TripDetail }) {
  const qc = useQueryClient();
  const me = useMe();
  const emailInvites = Boolean(me.data?.emailInvites);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("participant");
  const [partIds, setPartIds] = useState<string[]>([]);
  const [invited, setInvited] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<InviteEmailStatus>(null);
  const [copied, setCopied] = useState(false);
  const invite = useMutation({
    mutationFn: () => api.invite(trip.id, email, role, role === "owner" ? [] : partIds),
    onSuccess: ({ members, email: status }) => {
      qc.setQueryData(["members", trip.id], members);
      setInvited(email.trim().toLowerCase());
      setEmailStatus(status);
      setEmail("");
    },
  });
  const link = `${location.origin}/trips/${trip.id}`;
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const mailto = invited
    ? `mailto:${invited}?subject=${encodeURIComponent(`You're invited: ${trip.name}`)}&body=${encodeURIComponent(
        `I've added you to "${trip.name}" on Holiyays.\n\nOpen it here and sign in with this email address:\n${link}`,
      )}`
    : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    invite.mutate();
  };

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <h2 className="font-display text-2xl">Invite someone</h2>
      <Field label="Email">
        <input type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="friend@example.com" required autoComplete="email" />
      </Field>
      <fieldset className="space-y-2">
        <legend className="label mb-1">As a</legend>
        {(["participant", "follower", "owner"] as Role[]).map((r) => (
          <label key={r} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${role === r ? "border-line bg-paper" : "border-line"}`}>
            <input type="radio" name="role" className="mt-1 accent-[var(--color-accent)]" checked={role === r} onChange={() => setRole(r)} />
            <span>
              <span className="font-medium">{ROLE_LABELS[r]}</span>
              <span className="block text-sm text-muted">{ROLE_HINTS[r]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {trip.parts.length > 0 && role !== "owner" && (
        <div className="space-y-2">
          <p className="label">Which parts</p>
          <PartPicker parts={trip.parts} value={partIds} onChange={setPartIds} label="Which parts" />
          <p className="text-sm text-muted">
            {partIds.length
              ? "They'll only see these parts: their plans, and packing for them or the whole trip."
              : "They'll see the whole trip. Pick parts to share only some of it."}
          </p>
        </div>
      )}
      <FormError error={invite.error} />
      <button className="btn btn-primary w-full" disabled={invite.isPending}>
        {invite.isPending ? (emailInvites ? "Sending invite…" : "Adding…") : emailInvites ? "Add and email invite" : "Add to trip"}
      </button>
      {emailInvites && !invited && (
        <p className="text-sm text-muted">We'll email them a link to the trip, with who invited them and what they can do.</p>
      )}
      {invited && emailStatus === "sent" && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ok bg-ok/5 p-3 text-sm">
          <p>
            Invite emailed to <strong>{invited}</strong>. They sign in with that email.
          </p>
          <button type="button" className="btn min-h-11" onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
        </div>
      )}
      {invited && emailStatus !== "sent" && (
        <div className="space-y-3 rounded-lg border border-ok bg-ok/5 p-3 text-sm">
          <p>
            <strong>{invited}</strong> can now open this trip.{" "}
            {emailStatus === "failed" ? "The invite email didn't send, so share the link yourself." : "Send them the link so they know it's there."} They
            sign in with that email.
          </p>
          <div className="flex flex-wrap gap-2">
            {mailto && <a className="btn" href={mailto}>Email the link</a>}
            <button type="button" className="btn" onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
          </div>
        </div>
      )}
    </form>
  );
}

function ResendInvite({ trip, email }: { trip: TripDetail; email: string }) {
  const [sent, setSent] = useState(false);
  const resend = useMutation({
    mutationFn: () => api.resendInvite(trip.id, email),
    onSuccess: () => {
      setSent(true);
      setTimeout(() => setSent(false), 4000);
    },
  });
  return (
    <>
      <button
        className="label min-h-11 hover:text-ink disabled:opacity-60"
        onClick={() => resend.mutate()}
        disabled={resend.isPending || sent}
        aria-label={`Resend invite to ${email}`}
      >
        {resend.isPending ? "Sending…" : sent ? "Invite sent ✓" : "Resend invite"}
      </button>
      {resend.error && (
        <div className="order-last basis-full">
          <FormError error={resend.error} />
        </div>
      )}
    </>
  );
}

function MemberRow({ member, trip, me, emailInvites }: { member: Member; trip: TripDetail; me: string; emailInvites: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const manage = canManage(trip.role);
  const isMe = member.email === me;
  const setRole = useMutation({
    mutationFn: (input: { role?: Role; partIds?: string[] }) => api.updateMember(trip.id, member.email, input),
    onSuccess: (members) => qc.setQueryData(["members", trip.id], members),
  });
  const [editingParts, setEditingParts] = useState(false);
  const canEditParts = manage && member.role !== "owner" && trip.parts.length > 0;
  const remove = useMutation({
    mutationFn: () => api.removeMember(trip.id, member.email),
    onSuccess: () => {
      if (isMe) {
        qc.invalidateQueries({ queryKey: ["trips"] });
        navigate("/", { replace: true });
      } else qc.invalidateQueries({ queryKey: ["members", trip.id] });
    },
  });
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">
            {member.name || member.email.split("@")[0]} {isMe && <span className="text-muted">(you)</span>}
          </p>
          <p className="truncate font-mono text-xs text-muted">{member.email}</p>
          {!member.joinedAt && <p className="font-mono text-xs text-warn">Invited, not opened yet</p>}
        </div>
        {manage && !isMe ? (
          <select
            aria-label={`Role for ${member.email}`}
            className="field w-auto min-h-9 py-1 font-mono text-xs uppercase"
            value={member.role}
            disabled={setRole.isPending}
            onChange={(e) => setRole.mutate({ role: e.target.value as Role })}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
        ) : (
          <RoleStamp role={member.role} />
        )}
      </div>
      {trip.parts.length > 0 && member.role !== "owner" && (
        <div className="flex flex-wrap items-center gap-2">
          {member.partIds.length ? (
            <PartStamps partIds={member.partIds} parts={trip.parts} />
          ) : (
            <span className="text-xs font-semibold text-muted">Whole trip</span>
          )}
          {canEditParts && (
            <button className="label min-h-9 hover:text-ink" onClick={() => setEditingParts((v) => !v)} aria-expanded={editingParts}>
              {editingParts ? "Done" : "Change parts"}
            </button>
          )}
        </div>
      )}
      {editingParts && canEditParts && (
        <PartPicker
          parts={trip.parts}
          value={member.partIds}
          onChange={(partIds) => setRole.mutate({ partIds })}
          label={`Parts for ${member.email}`}
        />
      )}
      {(manage || isMe) && (
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {manage && !isMe && !member.joinedAt && emailInvites && !confirming && <ResendInvite trip={trip} email={member.email} />}
          {confirming ? (
            <>
              <button className="btn btn-ghost min-h-9 text-sm" onClick={() => setConfirming(false)}>Cancel</button>
              <button className="btn btn-danger min-h-9 text-sm" onClick={() => remove.mutate()} disabled={remove.isPending}>
                {isMe ? "Leave trip" : "Remove"}
              </button>
            </>
          ) : (
            <button className="label hover:text-danger" onClick={() => setConfirming(true)}>
              {isMe ? "Leave" : "Remove"}
            </button>
          )}
        </div>
      )}
      <FormError error={setRole.error || remove.error} />
    </li>
  );
}

export function People() {
  const trip = useOutletContext<TripDetail>();
  const me = useMe();
  const members = useQuery({ queryKey: ["members", trip.id], queryFn: () => api.members(trip.id) });
  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="font-display text-2xl">On this trip</h2>
        {members.isPending ? (
          <Loading />
        ) : members.isError ? (
          <ErrorState error={members.error} />
        ) : (
          <ul className="divide-y divide-dashed divide-rule">
            {members.data.map((m) => (
              <MemberRow key={m.email} member={m} trip={trip} me={me.data?.email ?? ""} emailInvites={Boolean(me.data?.emailInvites)} />
            ))}
          </ul>
        )}
      </section>
      {canManage(trip.role) && <InviteForm trip={trip} />}
    </div>
  );
}
