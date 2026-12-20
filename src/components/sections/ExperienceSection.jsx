import React from "react";
import Build from "@/components/agents/Build";
import { education, experience } from "@/data/profile";
import { useLanguage } from "@/i18n/LanguageProvider";

// Every line of an entry is its own agent-built layer.
const Entry = ({ period, title, place, description, children }) => (
  <li className="grid gap-2 py-8 first:pt-0 sm:grid-cols-[9rem_1fr] sm:gap-6">
    <Build as="p" kind="text" label="time" className="pt-1 font-mono text-xs text-muted-foreground">
      {period}
    </Build>
    <div className="space-y-2">
      <Build as="h3" kind="text" label="h3" className="text-xl font-medium tracking-tight">
        {title}
      </Build>
      {place && (
        <Build as="p" kind="text" label="p" className="text-sm font-medium text-muted-foreground">
          {place}
        </Build>
      )}
      <Build
        as="p"
        kind="text"
        label="p"
        className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground"
      >
        {description}
      </Build>
      {children && <div className="pt-3">{children}</div>}
    </div>
  </li>
);

const Column = ({ title, children }) => (
  <div>
    <Build
      as="h3"
      kind="text"
      label="h3"
      className="mb-8 border-b pb-4 text-sm font-medium uppercase tracking-[0.08em]"
    >
      {title}
    </Build>
    <ul>{children}</ul>
  </div>
);

const ExperienceSection = () => {
  const { t, pick } = useLanguage();

  return (
    <section id="experience" className="scroll-mt-16 border-b">
      <div className="mx-auto max-w-[1400px] px-4 py-20 md:px-6 md:py-28">
        <Build
          as="h2"
          kind="text"
          label="h2"
          className="mb-14 max-w-[14ch] text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-[-0.04em] md:mb-20"
        >
          {t("experience.title")}
        </Build>

        <div className="grid gap-16 lg:grid-cols-2 lg:gap-12">
          <Column title={t("experience.work")}>
            {experience.map((item) => (
              <Entry
                key={item.id}
                period={pick(item.period)}
                title={pick(item.role)}
                place={item.company}
                description={pick(item.description)}
              >
                <dl className="space-y-3 border-l pl-4 pt-1 text-sm">
                  {item.highlights.map((highlight) => (
                    <Build key={pick(highlight.name)} kind="text" label="dt">
                      <dt className="font-medium">{pick(highlight.name)}</dt>
                      <dd className="text-muted-foreground">{pick(highlight.detail)}</dd>
                    </Build>
                  ))}
                </dl>
              </Entry>
            ))}
          </Column>

          <Column title={t("experience.education")}>
            {education.map((item) => (
              <Entry
                key={item.id}
                period={pick(item.period)}
                title={pick(item.title)}
                place={item.place}
                description={pick(item.description)}
              />
            ))}
          </Column>
        </div>
      </div>
    </section>
  );
};

export default ExperienceSection;
