"use client";

import { Cake, CalendarPlus, ListTodo, CheckCheck, Clock, Target, Upload, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Avatar, Card, ChannelChip, ChannelIcon, ConfidenceChip, Empty, PageHeader, StatTile, StatusChip } from "@/components/ui";
import { WeeklyChart } from "@/components/weekly-chart";
import { addDays, age, daysAgo, daysToBirthday, fmtDate, longToday, relative, toIso } from "@/lib/dates";
import { allOpportunities, allowedChannels, birthdaysDue, canMarket, fullName, initials, lastContact, renewals, suggestions } from "@/lib/rules";
import { birthdayCalendar } from "@/lib/ics";
import { download } from "@/lib/send";
import { useStore } from "@/lib/store";
import { CHANNELS, type Channel } from "@/lib/types";
import { t } from "@/lib/i18n";
import { todayList } from "@/lib/today";
import { AgendaItem, byWhen } from "@/components/agenda";

export default function Dashboard() {
  const { db } = useStore();
  const withDob = db.customers.filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.dob)).length;
  const v = useMemo(() => {
    const byId = new Map(db.customers.map((c) => [c.id, c]));
    const birthdays = db.customers.map((c) => ({ c, in: daysToBirthday(c.dob) })).filter((x): x is { c: typeof x.c; in: number } => x.in !== null && x.in <= 30).sort((a, b) => a.in - b.in);
    const opps = allOpportunities(db).filter((o) => o.status === "open");
    const strong = opps.filter((o) => o.confidence === "high");
    const quiet = db.customers.filter((c) => { const d = daysAgo(lastContact(db, c.id)); return d === null || d > 365; }).length;
    const replies = db.events.filter((e) => e.kind === "reply" && !e.handled).sort((a, b) => b.ts - a.ts);
    // Twelve weekly buckets ending this week.
    const start = addDays(new Date(), -83);
    const weeks = Array.from({ length: 12 }, (_, i) => ({ week: toIso(addDays(start, i * 7)), sent: 0 }));
    const stats: Record<Channel, { sent: number; replied: number }> = { email: { sent: 0, replied: 0 }, whatsapp: { sent: 0, replied: 0 }, sms: { sent: 0, replied: 0 } };
    for (const e of db.events) {
      const d = daysAgo(e.date);
      if (d === null || d > 83 || !e.channel) continue;
      if (e.kind === "sent") { weeks[Math.min(11, Math.floor((83 - d) / 7))].sent++; stats[e.channel].sent++; }
      if (e.kind === "reply") stats[e.channel].replied++;
    }
    // Open to-dos, calls and meetings that are overdue or due within a week.
    const week = toIso(addDays(new Date(), 7));
    const agenda = db.tasks.filter((x) => !x.done && x.due <= week && byId.has(x.customerId)).sort(byWhen);
    return { agenda, byId, birthdays, opps, strong, quiet, replies, weeks, stats, due: birthdaysDue(db).length, pending: suggestions(db).list.length, today: todayList(db).items.length, ending: renewals(db, 90) };
  }, [db]);

  if (db.customers.length === 0) {
    return (
      <>
        <PageHeader title={t("Dashboard")} subtitle={longToday()} />
        <div className="card p-8 text-center">
          <Users className="mx-auto h-10 w-10 text-primary" aria-hidden />
          <h2 className="mt-4 text-xl font-bold text-white">{t("Your workspace is ready")}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">{t("Import your customer list from Excel or CSV. Each row becomes a profile, and the system starts finding birthdays, opportunities and messages to send.")}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/import/" className="btn btn-primary"><Upload className="h-4 w-4" /> {t("Import customers")}</Link>
            <Link href="/customers/?new=1" className="btn"><UserPlus className="h-4 w-4" /> {t("Add one by hand")}</Link>
          </div>
        </div>
      </>
    );
  }

  const sentTotal = CHANNELS.reduce((s, ch) => s + v.stats[ch].sent, 0);
  return (
    <>
      <PageHeader title={t("Dashboard")} subtitle={longToday()}>
        <Link href="/today/" className="btn btn-primary" data-testid="open-today"><ListTodo className="h-4 w-4" /> {t("Today's list ({n})", { n: v.today })}</Link>
        {v.due > 0 && <Link href="/queue/?c=birthday" className="btn btn-accent"><Cake className="h-4 w-4" /> {v.due === 1 ? t("Send 1 birthday greeting") : t("Send {n} birthday greetings", { n: v.due })}</Link>}
        {v.pending > 0 && <Link href="/approvals/" className="btn btn-primary"><CheckCheck className="h-4 w-4" /> {v.pending === 1 ? t("Review 1 message") : t("Review {n} messages", { n: v.pending })}</Link>}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label={t("Customers")} value={db.customers.length} note={t(`${db.customers.filter(canMarket).length} agreed to offers`)} icon={<Users className="h-5 w-5" />} />
        <StatTile label={t("Open opportunities")} value={v.opps.length} note={t(`${v.strong.length} strong fits`)} icon={<Target className="h-5 w-5" />} />
        <StatTile label={t("Awaiting approval")} value={v.pending} note={t("drafted messages")} icon={<CheckCheck className="h-5 w-5" />} />
        <StatTile label={t("Birthdays, next 30 days")} value={v.birthdays.length} note={t(`${v.birthdays.filter((b) => b.in <= 7).length} this week`)} icon={<Cake className="h-5 w-5" />} />
        <StatTile label={t("No contact for a year")} value={v.quiet} note={t("none recorded here")} icon={<Clock className="h-5 w-5" />} />
      </div>

      <Card title={t("Today and this week")} className="mt-4" action={<Link href="/inbox/" className="text-xs text-primary hover:underline">{t("Plan a call or meeting")}</Link>}>
        {v.agenda.length === 0 ? <Empty>{t("Nothing planned for the next 7 days. Plan calls and meetings on a customer's profile.")}</Empty> : (
          <ul className="grid grid-cols-1 gap-x-4 px-3 pb-3 pt-2 md:grid-cols-2" data-testid="dashboard-agenda">
            {v.agenda.slice(0, 10).map((task) => <AgendaItem key={task.id} task={task} customer={v.byId.get(task.customerId)} />)}
          </ul>
        )}
        {v.agenda.length > 10 && <p className="px-5 pb-4 text-xs text-mute">{t("and {n} more", { n: v.agenda.length - 10 })}</p>}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title={t("Messages sent per week")} className="lg:col-span-2" action={<span className="text-xs text-mute">{t("{n} in 12 weeks", { n: sentTotal })}</span>}>
          <WeeklyChart data={v.weeks} />
        </Card>

        <Card title={t("Upcoming birthdays")} action={<span className="text-xs text-mute">{t("next 30 days")}</span>}>
          {withDob > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-5 pt-2 text-xs text-mute">
              <button className="inline-flex items-center gap-1 text-primary hover:underline" data-testid="birthday-calendar"
                onClick={() => download("geburtstage.ics", birthdayCalendar(db.customers, `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/queue/?c=birthday`), "text/calendar")}>
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden /> {t("All {n} birthdays to my calendar", { n: withDob })}
              </button>
              <span>{t("Yearly reminder at 8:00. Import the file into Outlook, Google or the OVB calendar; download it again after adding customers.")}</span>
            </div>
          )}
          {v.birthdays.length === 0 ? <Empty>{t("No birthdays in the next 30 days.")}</Empty> : (
            <ul className="mt-2 max-h-64 overflow-y-auto px-2 pb-3">
              {v.birthdays.map(({ c, in: d }) => {
                const ch = allowedChannels(c)[0];
                const a = age(c.dob);
                return (
                  <li key={c.id}>
                    <Link href={`/customers/view/?id=${c.id}`} className="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-white/5">
                      <Avatar text={initials(c)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-white">{fullName(c)}</span>
                        <span className="block text-xs text-mute">{d === 0 ? t("Today") : d === 1 ? t("Tomorrow") : t("In {n} days", { n: d })}{a !== null ? ` · ${t("turns {n}", { n: d === 0 ? a : a + 1 })}` : ""}</span>
                      </span>
                      {ch ? <StatusChip tone="good"><ChannelIcon channel={ch} className="h-3 w-3" /> {t("Can greet")}</StatusChip> : <StatusChip tone="mute">{t("No consent")}</StatusChip>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title={t("Strongest opportunities")} className="lg:col-span-2" action={<Link href="/opportunities/" className="text-xs text-primary hover:underline">{t("All opportunities")}</Link>}>
          {v.strong.length === 0 ? <Empty>{t("No strong opportunities right now.")}</Empty> : (
            <ul className="mt-2 px-2 pb-3">
              {v.strong.slice(0, 7).map((o) => {
                const c = v.byId.get(o.customerId)!;
                return (
                  <li key={o.key}>
                    <Link href={`/customers/view/?id=${c.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 hover:bg-white/5">
                      <Avatar text={initials(c)} />
                      <span className="min-w-0 flex-1 basis-48">
                        <span className="block text-sm font-medium text-white">{fullName(c)} · {t(o.product)}</span>
                        <span className="block text-xs text-mute">{t(o.reason)}</span>
                      </span>
                      <ConfidenceChip level={o.confidence} />
                      {!canMarket(c) && <StatusChip tone="mute">{t("Raise in person")}</StatusChip>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title={t("New replies")} action={<Link href="/inbox/" className="text-xs text-primary hover:underline">{t("Open inbox")}</Link>}>
          {v.replies.length === 0 ? <Empty>{t("No unanswered replies.")}</Empty> : (
            <ul className="mt-2 px-2 pb-3">
              {v.replies.slice(0, 5).map((x) => {
                const c = v.byId.get(x.customerId);
                if (!c) return null;
                return (
                  <li key={x.id}>
                    <Link href="/inbox/" className="block rounded-md px-3 py-2 hover:bg-white/5">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-white">{fullName(c)}</span>
                        <span className="shrink-0 text-xs text-mute">{relative(x.date)}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-xs text-ink-2">{x.text}</span>
                      {x.interest && <span className="mt-1.5 inline-block"><StatusChip tone="info">{t("Interested: {p}", { p: t(x.interest) })}</StatusChip></span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card title={t("Policies ending soon")} className="mt-4" action={<Link href="/customers/?view=renewals" className="text-xs text-primary hover:underline">{t("Show these customers")}</Link>}>
        {v.ending.length === 0 ? <Empty>{t("No policy with a recorded end date ends in the next 90 days. Add end dates on the customer profile to get reminders.")}</Empty> : (
          <ul className="mt-2 grid grid-cols-1 gap-x-4 px-2 pb-3 md:grid-cols-2">
            {v.ending.slice(0, 8).map((r, i) => (
              <li key={`${r.customer.id}|${r.product}|${i}`}>
                <Link href={`/customers/view/?id=${r.customer.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 hover:bg-white/5">
                  <Avatar text={initials(r.customer)} />
                  <span className="min-w-0 flex-1 basis-32">
                    <span className="block text-sm font-medium text-white">{fullName(r.customer)} · {t(r.product)}</span>
                    <span className="block text-xs text-mute">{fmtDate(r.until)}</span>
                  </span>
                  <StatusChip tone={r.days < 0 ? "bad" : r.days <= 30 ? "warn" : "info"}>{r.days < 0 ? t("Ended {n} days ago", { n: -r.days }) : r.days === 0 ? t("Ends today") : t("In {n} days", { n: r.days })}</StatusChip>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {v.ending.length > 8 && <p className="px-5 pb-4 text-xs text-mute">{t("and {n} more", { n: v.ending.length - 8 })}</p>}
      </Card>

      <Card title={t("Channel performance")} className="mt-4" action={<span className="text-xs text-mute">{t("last 12 weeks")}</span>}>
        <div className="mt-2 overflow-x-auto pb-2">
          <table className="w-full">
            <thead><tr><th className="th">{t("Channel")}</th><th className="th text-right">{t("Sent")}</th><th className="th text-right">{t("Replies logged")}</th><th className="th text-right">{t("Reply rate")}</th></tr></thead>
            <tbody>
              {CHANNELS.map((ch) => (
                <tr key={ch}>
                  <td className="td"><ChannelChip channel={ch} /></td>
                  <td className="td text-right tabular-nums">{v.stats[ch].sent}</td>
                  <td className="td text-right tabular-nums">{v.stats[ch].replied}</td>
                  <td className="td text-right tabular-nums">{v.stats[ch].sent ? `${Math.round((v.stats[ch].replied / v.stats[ch].sent) * 100)}%` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
