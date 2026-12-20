import React, { useState } from "react";
import { ArrowUp, ArrowUpRight, Check, Copy, Download, Mail } from "lucide-react";
import Build from "@/components/agents/Build";
import { profile } from "@/data/profile";
import { useLanguage } from "@/i18n/LanguageProvider";

const COPY_LABEL_KEY = {
  idle: "contact.copyEmail",
  copied: "contact.copied",
  error: "contact.copyFailed",
};

const ContactSection = () => {
  const [copyState, setCopyState] = useState("idle");
  const { t } = useLanguage();
  const [titleTop, titleBottom] = t("contact.title");

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
    setTimeout(() => setCopyState("idle"), 2000);
  };

  const links = [
    { label: "LinkedIn", href: profile.links.linkedin, icon: ArrowUpRight, external: true },
    { label: "GitHub", href: profile.links.github, icon: ArrowUpRight, external: true },
    { label: t("contact.downloadCv"), href: profile.cv, icon: Download, download: true },
  ];

  return (
    <section id="contact" className="scroll-mt-16">
      <div className="mx-auto grid max-w-[1400px] gap-14 px-4 py-20 md:px-6 md:py-32 lg:grid-cols-12 lg:gap-6">
        <div className="min-w-0 lg:col-span-8">
          <Build
            as="h2"
            kind="text"
            label="h2"
            className="text-[clamp(2rem,9vw,7rem)] font-semibold uppercase leading-[0.92] tracking-[-0.04em]"
          >
            {titleTop}
            <br />
            {titleBottom}
          </Build>
          <Build
            as="p"
            kind="text"
            label="p"
            className="mt-8 max-w-[48ch] text-muted-foreground md:text-lg"
          >
            {t("contact.lead")}
          </Build>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Build
              as="a"
              label="a"
              href={`mailto:${profile.email}`}
              className="inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-3 text-sm font-medium uppercase tracking-[0.08em] text-background transition-transform active:scale-[0.98]"
            >
              <Mail className="h-4 w-4" strokeWidth={1.75} />
              {t("contact.getInTouch")}
            </Build>
            <Build
              as="button"
              label="button"
              type="button"
              onClick={copyEmail}
              className="inline-flex items-center gap-2 rounded-full border bg-card px-5 py-3 font-mono text-xs transition-colors hover:border-foreground/30 active:scale-[0.98]"
              aria-label={t(COPY_LABEL_KEY.idle)}
            >
              {copyState === "copied" ? (
                <Check className="h-3.5 w-3.5 text-success" />
              ) : (
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              <span aria-live="polite">
                {copyState === "idle" ? profile.email : t(COPY_LABEL_KEY[copyState])}
              </span>
            </Build>
          </div>
        </div>

        <ul className="self-end lg:col-span-3 lg:col-start-10">
          {links.map(({ label, href, icon: Icon, external, download }) => (
            <Build as="li" label="li" key={label} className="border-b first:border-t">
              <a
                href={href}
                {...(external && { target: "_blank", rel: "noopener noreferrer" })}
                {...(download && { download: true })}
                className="group flex items-center justify-between py-4 text-sm uppercase tracking-[0.08em] transition-colors hover:text-brand"
              >
                {label}
                <Icon className="h-4 w-4 transition-transform group-hover:-translate-y-0.5" strokeWidth={1.75} />
              </a>
            </Build>
          ))}
        </ul>
      </div>

      <footer className="border-t">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-6 text-sm text-muted-foreground md:px-6">
          <Build as="span" kind="text" label="small">
            &copy; {new Date().getFullYear()} {profile.fullName}
          </Build>
          <Build
            as="a"
            label="a"
            href="#hero"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
          >
            {t("contact.backToTop")} <ArrowUp className="h-3.5 w-3.5" />
          </Build>
        </div>
      </footer>
    </section>
  );
};

export default ContactSection;
