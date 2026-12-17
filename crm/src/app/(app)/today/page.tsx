"use client";

import { Cake, CheckCircle2, Inbox, Send, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { AgendaItem } from "@/components/agenda";
import { Composer } from "@/components/composer";
import { Avatar, ConfidenceChip, PageHeader, StatusChip } from "@/components/ui";
import { auditName, replyOutcome, setOpp } from "@/lib/actions";
import { longToday, relative } from "@/lib/dates";
import { fullName, initials } from "@/lib/rules";
import { useStore } from "@/lib/store";
import { todayList, type TodayItem } from "@/lib/today";
import { t } from "@/lib/i18n";

/** One short list for the day: what needs doing first, at most 15 things. */
export default function Today() {
  const { db, update } = useStore();
  const { items, more, doneToday } = useMemo(() => todayList(db), [db]);
  const max = db.settings.todayMax ?? 15;

  const head = (c: TodayItem["customer"], note: string, chip?: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar text={initials(c)} />
      <div className="min-w-0 flex-1 basis-40">
        <Link href={`/customers/view/?id=${c.id}`} className="font-medium text-white hover:underline">{fullName(c)}</Link>
        <p className="text-xs text-mute">{note}</p>
      </div>
      {chip}
    </div>
  );

  const row = (it: TodayItem, n: number) => {
    const c = it.customer;
    let body: React.ReactNode;
    if (it.kind === "reply") body = (
      <>
        {head(c, `${t("Customer replied")} · ${relative(it.event.date)}`, <StatusChip tone="info"><Inbox className="h-3 w-3" /> {t("Reply")}</StatusChip>)}
        <p className="mt-2 text-sm text-ink">{it.event.text}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => update((d) => replyOutcome(d, it.event.id, "interested"), `Reply interested: ${auditName(c)}`)}><ThumbsUp className="h-4 w-4" /> {t("Interested")}</button>
          <button className="btn btn-danger" onClick={() => update((d) => replyOutcome(d, it.event.id, "declined"), `Reply not interested: ${auditName(c)}`)}><ThumbsDown className="h-4 w-4" /> {t("Not interested")}</button>
          <Link href="/inbox/" className="btn">{t("Appointment or more")}</Link>
        </div>
      </>
    );
    else if (it.kind === "task") body = <ul><AgendaItem task={it.task} customer={c} /></ul>;
    else if (it.kind === "birthday") body = (
      <>
        {head(c, t("Birthday greeting due"), <StatusChip tone="good"><Cake className="h-3 w-3" /> {t("Birthday")}</StatusChip>)}
        <div className="mt-3"><Link href="/queue/?c=birthday" className="btn btn-accent"><Cake className="h-4 w-4" /> {t("Send birthday greeting")}</Link></div>
      </>
    );
    else {
      const s = it.suggestion;
      body = (
        <>
          {head(c, `${t(s.kind)} · ${t(s.opportunity.product)}${c.pilot ? ` · ${t("Pilot")}` : ""}`, <ConfidenceChip level={s.opportunity.confidence} />)}
          <p className="mt-2 text-xs text-ink-2"><span className="text-mute">{t("Why:")} </span>{t(s.opportunity.reason)}</p>
          <div className="mt-3">
            <Composer key={s.id} collapsed customer={c} text={s.text} purpose="marketing" product={s.opportunity.product} label={s.kind === "Question" ? t("Car question sent") : `${s.kind} sent: ${s.opportunity.product}`} />
          </div>
          <button className="mt-2 text-xs text-mute hover:text-bad" onClick={() => update((d) => setOpp(d, c.id, s.opportunity.product, "dismissed"), `Dismissed ${s.opportunity.product} suggestion for ${auditName(c)}`)}>{t("Not now, skip this offer")}</button>
        </>
      );
    }
    return (
      <li key={it.id} className="card flex gap-3 p-4" data-testid="today-item" data-kind={it.kind}>
        <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-night-2 text-xs font-semibold text-mute">{n}</span>
        <div className="min-w-0 flex-1">{body}</div>
      </li>
    );
  };

  return (
    <>
      <PageHeader title={t("Today")} subtitle={`${longToday()} · ${t("at most {n} things, most important first", { n: max })}`}>
        <StatusChip tone={doneToday ? "good" : "mute"}><CheckCircle2 className="h-3 w-3" /> {t("{n} done today", { n: doneToday })}</StatusChip>
      </PageHeader>
      {items.length === 0 ? (
        <div className="card p-8 text-center" data-testid="today-empty">
          <CheckCircle2 className="mx-auto h-10 w-10 text-good" aria-hidden />
          <h2 className="mt-4 text-xl font-bold text-white">{t("All done for today")}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">{t("No replies, calls or greetings are waiting. New offers come back tomorrow, so customers are not contacted too often.")}</p>
          <Link href="/approvals/" className="btn mt-5"><Send className="h-4 w-4" /> {t("See all suggested messages")}</Link>
        </div>
      ) : (
        <ol className="space-y-3" data-testid="today-list">{items.map((it, i) => row(it, i + 1))}</ol>
      )}
      {more > 0 && <p className="mt-3 text-sm text-warn">{t("{n} more replies, calls or greetings are waiting. They move up as you finish these.", { n: more })}</p>}
    </>
  );
}
