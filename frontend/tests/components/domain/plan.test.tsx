import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  AddToPlanControl,
  type AddToPlanControlProps,
  type AddToPlanTerm,
} from "@/components/domain/add-to-plan-control";
import { PlanMap, compactColumns, type PlanMapTerm } from "@/components/domain/plan-map";
import { layoutTerm } from "@/components/domain/plan-layout";
import {
  MIN_DETAIL_RATINGS,
  RatingSummary,
  safeRmpUrl,
  shownTags,
} from "@/components/domain/rating-summary";
import {
  REQUIREMENTS_SCOPE,
  RequirementSlots,
  type RequirementSlot,
} from "@/components/domain/requirement-slots";
import { SeatBar, seatSummary } from "@/components/domain/seat-bar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { seenText, spokenText } from "../../helpers/text";

const done = (code: string) => ({ status: "done" as const, code, credits: 1 });
const now = (code: string) => ({ status: "in-progress" as const, code, credits: 1 });

/** The Lakeside mockup plan: 8 done, 4 this term (Fall 2026), HIS 357 planned for Fall 2027. */
const PLAN: PlanMapTerm[] = [
  {
    termCode: "202501",
    label: "Fall 2025",
    slots: ["WRI 101", "CSC 121", "MAT 112", "ECO 101"].map(done),
  },
  {
    termCode: "202502",
    label: "Spring 2026",
    slots: ["MAT 113", "CHE 115", "ART 101", "SPA 101"].map(done),
  },
  {
    termCode: "202601",
    label: "Fall 2026",
    isCurrent: true,
    slots: ["CSC 221", "ECO 232", "ENG 260", "ENV 237"].map(now),
  },
  { termCode: "202602", label: "Spring 2027", slots: [] },
  {
    termCode: "202701",
    label: "Fall 2027",
    slots: [{ status: "planned", code: "HIS 357", credits: 1 }],
  },
  { termCode: "202702", label: "Spring 2028", slots: [] },
  { termCode: "202801", label: "Fall 2028", slots: [] },
  { termCode: "202802", label: "Spring 2029", slots: [] },
];

function rowView(container: HTMLElement) {
  return within(container.querySelector<HTMLElement>('[data-layout="row"]')!);
}
function yearsView(container: HTMLElement) {
  return within(container.querySelector<HTMLElement>('[data-layout="years"]')!);
}

describe("PlanMap", () => {
  it("totals credits and reads the progress bar out", () => {
    render(<PlanMap terms={PLAN} requiredCredits={32} />);
    expect(screen.getByText("12").parentElement).toHaveTextContent("12 of 32 credits");
    const bar = screen.getByRole("img", {
      name: "12 of 32 credits: 8 done, 4 in progress, 1 planned",
    });
    const [doneSeg, nowSeg, plannedSeg] = [...bar.children] as HTMLElement[];
    expect(doneSeg!.style.width).toBe("25%");
    expect(nowSeg!.style.width).toBe("12.5%");
    expect(plannedSeg!.style.width).toBe("3.125%");
  });

  it("keeps red for now: planned is grey stripes and the key is neutral, like the cells", () => {
    render(<PlanMap terms={PLAN} requiredCredits={32} />);
    const bar = screen.getByRole("img", { name: /^12 of 32 credits/ });
    const [, nowSeg, plannedSeg] = [...bar.children] as HTMLElement[];
    expect(nowSeg).toHaveClass("bg-primary-fill");
    // The same "planned" as the map's dark dashed outline, not red stripes.
    expect(plannedSeg).toHaveClass("bg-stripes-planned");
    expect(bar.parentElement!.innerHTML).not.toMatch(/stripes-primary/);
    // In-progress cells take their course's colour, so the key's swatch is a neutral solid outline.
    const key = screen.getByRole("list", { name: "Key" });
    expect(within(key).getByText("In progress").querySelector("span")).toHaveClass(
      "border-fg-2",
      "bg-surface-2",
    );
    expect(key.innerHTML).not.toMatch(/primary/);
  });

  it("shows every term in one row with status in words, never by hue alone", () => {
    const { container } = render(<PlanMap terms={PLAN} requiredCredits={32} />);
    const row = rowView(container);
    const current = row.getByRole("list", { name: "Fall 2026, current term" });
    expect(
      within(current)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "CSC 221CSC 221, in progress",
      "ECO 232ECO 232, in progress",
      "ENG 260ENG 260, in progress",
      "ENV 237ENV 237, in progress",
    ]);
    const cell = within(current).getAllByRole("listitem")[0]!;
    expect(cell).toHaveAttribute("data-status", "in-progress");
    expect(cell).toHaveClass("bg-course-lake-wash", "border-course-lake");
    const fall27 = row.getByRole("list", { name: "Fall 2027" });
    expect(fall27).toHaveTextContent("HIS 357, planned");
    expect(fall27).toHaveTextContent("3 open slots");
    expect(within(fall27).getAllByRole("listitem")[0]).toHaveClass(
      "border-dashed",
      "border-course-teal",
    );
    expect(row.getByRole("list", { name: "Fall 2025" })).toHaveTextContent("WRI 101, done");
    expect(row.getByRole("list", { name: "Spring 2027" })).toHaveTextContent("4 open slots");
    expect(screen.getByRole("list", { name: "Key" })).toHaveTextContent(
      "DoneIn progressPlannedOpen",
    );
  });

  it("groups terms into academic-year rows for narrow screens", () => {
    const { container } = render(<PlanMap terms={PLAN} requiredCredits={32} />);
    const years = yearsView(container);
    expect(years.getByText("2025–26")).toBeInTheDocument();
    expect(years.getByText("2028–29")).toBeInTheDocument();
    // Full labels on phones, "F25" on the one-row layout.
    expect(years.getByText("Fall 2025")).toBeInTheDocument();
    expect(rowView(container).getByText("F25")).toBeInTheDocument();
    expect(rowView(container).getByText(/F26 · now/)).toBeInTheDocument();
    // Two slots per line in the year rows.
    const fall25 = years.getByRole("list", { name: "Fall 2025" });
    expect(fall25.style.gridTemplateColumns).toBe("repeat(2, minmax(0, 1fr))");
  });

  it("spans 2-credit courses over two slots and lists 0-credit courses instead of slotting them", () => {
    const { container } = render(
      <PlanMap
        requiredCredits={32}
        terms={[
          {
            termCode: "202501",
            label: "Fall 2025",
            slots: [
              { status: "done", code: "HUM 103", credits: 2 },
              done("MAT 112"),
              { status: "done", code: "MUS 010", credits: 0 },
            ],
          },
          { termCode: "202503", label: "Summer 2026", slots: [done("ENV 201")] },
        ]}
      />,
    );
    const fall = rowView(container).getByRole("list", { name: "Fall 2025" });
    const hum = within(fall).getByText("HUM 103, done, 2 credits").closest("li")!;
    expect(hum.style.height).toBe("4.0625rem"); // two 1.875rem slots and the gap between them
    expect(fall).toHaveTextContent("1 open slot");
    expect(fall).not.toHaveTextContent("MUS 010");
    expect(screen.getByTestId("plan-unslotted")).toHaveTextContent(
      "No credit, not slotted: MUS 010 (Fall 2025, done)",
    );
    expect(screen.getByText("4").parentElement).toHaveTextContent("4 of 32 credits");
    // The summer sits under its year, across both columns, with four slots per line.
    const summer = yearsView(container).getByRole("list", { name: "Summer 2026" });
    expect(summer.style.gridTemplateColumns).toBe("repeat(4, minmax(0, 1fr))");
    expect(within(summer).getAllByRole("listitem")[0]!.style.gridColumn).toBe("span 1");
    const yearFall = yearsView(container).getByRole("list", { name: "Fall 2025" });
    expect(
      within(yearFall).getByText("HUM 103, done, 2 credits").closest("li")!.style.gridColumn,
    ).toBe("span 2");
  });

  it("renders a compact preview as one labelled image", () => {
    render(
      <PlanMap
        variant="compact"
        terms={PLAN}
        requiredCredits={32}
        highlightTermCode="202701"
        label="Plan preview"
      />,
    );
    expect(
      screen.getByRole("img", {
        name: "Plan preview: 8 done, 4 in progress, 1 planned of 32 credits. Fall 2027 selected.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("F27")).toHaveClass("text-primary");
    expect(screen.queryByText("CSC 221")).not.toBeInTheDocument();
    // Eight columns fit: no scrolling region.
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("leaves empty summers out of the compact preview and scrolls rather than squeeze labels", () => {
    const summer = (termCode: string, label: string, slots: PlanMapTerm["slots"] = []) => ({
      termCode,
      label,
      slots,
    });
    // A plan with a summer after every year (Su26 has a course, Su27 and Su28 are empty).
    const withSummers: PlanMapTerm[] = [
      ...PLAN.slice(0, 2),
      summer("202503", "Summer 2026", [done("ENV 201")]),
      ...PLAN.slice(2, 4),
      summer("202603", "Summer 2027"),
      ...PLAN.slice(4, 6),
      summer("202703", "Summer 2028"),
      ...PLAN.slice(6),
    ];
    const layouts = withSummers.map((t) => layoutTerm(t));
    expect(compactColumns(layouts).map((l) => l.short)).toEqual([
      "F25",
      "S26",
      "Su26",
      "F26",
      "S27",
      "F27",
      "S28",
      "F28",
      "S29",
    ]);
    // Adding to an empty summer keeps that summer.
    expect(compactColumns(layouts, "202603").map((l) => l.short)).toContain("Su27");

    render(<PlanMap variant="compact" terms={withSummers} requiredCredits={32} label="Preview" />);
    expect(screen.queryByText("Su27")).not.toBeInTheDocument();
    // Nine columns: each keeps a 12px-label width inside a keyboard-scrollable region.
    const region = screen.getByRole("region", { name: "Preview" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toHaveClass("overflow-x-auto");
    const img = within(region).getByRole("img");
    expect(img.style.gridTemplateColumns).toBe("repeat(9, minmax(2.25rem, 1fr))");
  });

  it("outlines open slots with the strong line colour (3:1), in the map and its key", () => {
    const { container } = render(<PlanMap terms={PLAN} requiredCredits={32} />);
    const open = container.querySelectorAll('[data-layout="row"] [data-status="open"]');
    expect(open.length).toBeGreaterThan(0);
    for (const cell of open) expect(cell).toHaveClass("border-dashed", "border-line-strong");
    const key = screen.getByRole("list", { name: "Key" });
    expect(within(key).getByText("Open").querySelector("span")).toHaveClass("border-line-strong");
  });
});

const SLOTS: RequirementSlot[] = [
  { id: "vprq", code: "VPRQ", label: "Visual and Performing Arts", status: "done" },
  {
    id: "ltrq",
    code: "LTRQ",
    label: "Literary Studies",
    status: "this-term",
    course: { code: "ENG 260", termLabel: "Fall 2026" },
  },
  {
    id: "htrq",
    code: "HTRQ",
    label: "Historical Thought",
    status: "open",
    course: { code: "HIS 357", termLabel: "Fall 2027" },
  },
  {
    id: "cult",
    code: "CULT",
    label: "Cultural Diversity",
    status: "planned",
    course: { code: "REL 201", termLabel: "Spring 2027" },
  },
  { id: "prrq", code: "PRRQ", label: "Philosophical and Religious Perspectives", status: "open" },
];

describe("RequirementSlots", () => {
  it("names every slot and its status in words, with the unofficial note", () => {
    render(<RequirementSlots slots={SLOTS} note="Each course fills one slot." />);
    const items = within(screen.getByRole("list", { name: "Requirements" })).getAllByRole(
      "listitem",
    );
    expect(items.map((li) => li.textContent)).toEqual([
      "VPRQ (Visual and Performing Arts)done: Done",
      "LTRQ (Literary Studies)this term: ENG 260",
      "HTRQ (Historical Thought)open: Open",
      "CULT (Cultural Diversity)planned: REL 201 · Spring 2027",
      "PRRQ (Philosophical and Religious Perspectives)open: Open",
    ]);
    expect(items[0]).toHaveClass("bg-surface-2");
    expect(items[1]).toHaveClass("bg-primary-wash");
    // Planned is a dark dashed outline (a red dashed box would read as an error).
    expect(items[3]).toHaveClass("border-dashed", "border-fg-2");
    // An open tile's dashed outline is its shape: the strong line colour keeps it at 3:1.
    expect(items[4]).toHaveClass("border-dashed", "border-line-strong");
    expect(
      screen.getByText("Unofficial — verify in Degree Works.").parentElement,
    ).toHaveTextContent("Unofficial — verify in Degree Works. Each course fills one slot.");
    expect(screen.getByRole("list", { name: "Key" })).toHaveTextContent("DoneThis termPlannedOpen");
  });

  it("always says what it checks and what it does not, at body size", () => {
    render(<RequirementSlots slots={SLOTS} />);
    const scope = screen.getByTestId("requirements-scope");
    expect(scope).toHaveTextContent(
      "Not a degree audit. MakeItSo checks Davidson’s general graduation requirements only, not your major or minor, GPA, waivers or substitutions. Degree Works is the college’s degree audit.",
    );
    expect(scope).toHaveTextContent(`${REQUIREMENTS_SCOPE.lead} ${REQUIREMENTS_SCOPE.body}`);
    // Body size (14px), not the 12px of the quiet notes.
    expect(scope).toHaveClass("text-sm");
    expect(scope).not.toHaveClass("text-xs");
  });

  it("highlights the slots a candidate course would fill in its course colour", () => {
    render(<RequirementSlots slots={SLOTS} candidate="HIS 357" />);
    const htrq = screen.getByText(/HTRQ/).closest("li")!;
    expect(htrq).toHaveAttribute("data-status", "candidate");
    expect(htrq).toHaveClass("border-course-teal", "bg-course-teal-wash");
    expect(htrq).toHaveTextContent("would be filled: HIS 357 fills");
    expect(screen.getByRole("list", { name: "Key" })).toHaveTextContent("Filled by HIS 357");
    // Unofficial note is always there, even without extra text.
    expect(screen.getByText("Unofficial — verify in Degree Works.")).toBeInTheDocument();
  });
});

const TERMS: AddToPlanTerm[] = [
  {
    code: "202601",
    label: "Fall 2026",
    availability: "offered",
    sectionCount: 1,
    note: "5th course",
  },
  { code: "202602", label: "Spring 2027", availability: "not-offered" },
  { code: "202701", label: "Fall 2027", availability: "not-yet-published" },
];

function Controlled(props: Partial<AddToPlanControlProps> & { onAdd?: (code: string) => void }) {
  const [value, setValue] = useState<string | null>(props.value ?? "202601");
  return (
    <AddToPlanControl
      terms={TERMS}
      courseCode="HIS 357"
      pending={false}
      {...props}
      value={value}
      onChange={(code) => {
        setValue(code);
        props.onChange?.(code);
      }}
      onAdd={props.onAdd ?? (() => {})}
    />
  );
}

describe("AddToPlanControl", () => {
  it("is a radio group whose options explain their availability", () => {
    render(<Controlled />);
    const group = screen.getByRole("group", { name: "Term to add HIS 357 to" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => (r as HTMLInputElement).checked)).toEqual([true, false, false]);
    expect(radios[0]).toHaveAccessibleName("Fall 2026");
    expect(radios[0]).toHaveAccessibleDescription("5th course");
    expect(radios[1]).toBeDisabled();
    expect(radios[1]).toHaveAccessibleDescription("Not offered");
    expect(radios[2]).toHaveAccessibleDescription("Not yet published");
    expect(screen.getByText("Not on the published schedule for Spring 2027.")).toBeInTheDocument();
    expect(screen.getByTestId("add-to-plan-explanation")).toHaveTextContent(
      "Offered in Fall 2026 · 1 section.",
    );
    expect(screen.getByRole("button", { name: "Add to Fall 2026" })).toBeEnabled();
  });

  it("marks the selected term with a 2px --primary outline, not a ring the dark theme cancels", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const [fall26, , fall27] = screen.getAllByRole("radio");
    const tile = (radio: HTMLElement | undefined) => radio!.closest("label")!;
    expect(tile(fall26)).toHaveClass("outline-2", "-outline-offset-2", "outline-primary");
    // A ring is a box-shadow: `--elev-card: none` (dark) wiped it out together with the card shadow.
    expect(tile(fall26).className).not.toMatch(/(^|\s)(ring-|shadow-)/);
    expect(tile(fall27)).not.toHaveClass("outline-primary");
    await user.click(tile(fall27));
    expect(tile(fall27)).toHaveClass("outline-primary");
    expect(tile(fall26)).not.toHaveClass("outline-primary");
  });

  it("moves with the arrow keys, skipping terms that cannot be chosen", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    const [fall26, , fall27] = screen.getAllByRole("radio");
    fall26!.focus();
    await user.keyboard("{ArrowRight}");
    expect(fall27).toBeChecked();
    expect(fall27).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith("202701");
    expect(screen.getByTestId("add-to-plan-explanation")).toHaveTextContent(
      "The Fall 2027 schedule isn’t published yet — we’ll flag it if HIS 357 isn’t offered.",
    );
    await user.keyboard("{ArrowLeft}");
    expect(fall26).toBeChecked();
  });

  it("adds to the chosen term, then reports pending and added states in text", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    const { rerender } = render(
      <AddToPlanControl
        terms={TERMS}
        value="202701"
        onChange={() => {}}
        onAdd={onAdd}
        pending={false}
        courseCode="HIS 357"
      />,
    );
    await user.click(screen.getByRole("button", { name: "Add to Fall 2027" }));
    expect(onAdd).toHaveBeenCalledWith("202701");

    rerender(
      <AddToPlanControl
        terms={TERMS}
        value="202701"
        onChange={() => {}}
        onAdd={onAdd}
        pending
        courseCode="HIS 357"
      />,
    );
    const busy = screen.getByRole("button", { name: "Adding to Fall 2027…" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).toHaveAttribute("aria-busy", "true");
    // A state to read, not a greyed-out control.
    expect(busy).toHaveClass("aria-disabled:opacity-100");
    await user.click(busy);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Adding HIS 357 to Fall 2027");

    rerender(
      <AddToPlanControl
        terms={TERMS}
        value="202701"
        onChange={() => {}}
        onAdd={onAdd}
        pending={false}
        added
        courseCode="HIS 357"
      />,
    );
    const inPlan = screen.getByRole("button", { name: "In your plan for Fall 2027" });
    expect(inPlan).toHaveClass("aria-disabled:opacity-100", "border-primary", "text-fg");
    await user.click(inPlan);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("HIS 357 is in your plan for Fall 2027");
  });

  it("explains why a not-offered or missing term cannot be added", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    const { rerender } = render(
      <AddToPlanControl
        terms={TERMS}
        value="202602"
        onChange={() => {}}
        onAdd={onAdd}
        pending={false}
      />,
    );
    const button = screen.getByRole("button", { name: "Not offered in Spring 2027" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    // Blocked: dimmed (the button's aria-disabled style), unlike pending or added.
    expect(button).not.toHaveClass("aria-disabled:opacity-100");
    await user.click(button);
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByTestId("add-to-plan-explanation")).toHaveTextContent(
      "This course isn’t on the Spring 2027 schedule, so it can’t be added to that term.",
    );
    rerender(
      <AddToPlanControl
        terms={TERMS}
        value={null}
        onChange={() => {}}
        onAdd={onAdd}
        pending={false}
      />,
    );
    expect(screen.getByRole("button", { name: "Choose a term" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });
});

describe("SeatBar", () => {
  it.each([
    [16, 24, 8, "open", 8, 2 / 3],
    [24, 24, 0, "full", 0, 1],
    [26, 24, -2, "over-enrolled", 0, 1],
    [0, 0, 0, "no-seats", 0, 0],
    [3, 0, -3, "no-seats", 0, 0],
    [0, 12, 12, "open", 12, 0],
  ])("summarises %i/%i (remaining %i) as %s", (current, max, remaining, state, open, fill) => {
    const s = seatSummary(current, max, remaining);
    expect(s.state).toBe(state);
    expect(s.open).toBe(open);
    expect(s.fill).toBeCloseTo(fill, 10);
  });

  it("reads '8 of 24 seats open · 16 enrolled' with a course-coloured bar", () => {
    const { container } = render(
      <SeatBar current={16} max={24} remaining={8} courseCode="HIS 357" />,
    );
    expect(container).toHaveTextContent("8 of 24 seats open 16 enrolled");
    const fill = container.querySelector<HTMLElement>("[aria-hidden] > div")!;
    expect(fill).toHaveClass("bg-course-teal");
    expect(fill.style.width).toBe("66.6667%");
  });

  it("says Over-enrolled when remaining is negative, never a negative seat count", () => {
    const { container } = render(<SeatBar current={26} max={24} remaining={-2} />);
    expect(container).toHaveTextContent("0 of 24 seats open Over-enrolled 26 enrolled");
    expect(container).not.toHaveTextContent("-2");
    expect(container.firstElementChild).toHaveAttribute("data-state", "over-enrolled");
  });

  it("handles a full section, a max-0 listing and the compact size", () => {
    const { container, rerender } = render(<SeatBar current={24} max={24} remaining={0} />);
    expect(container).toHaveTextContent("Full");
    rerender(<SeatBar current={0} max={0} remaining={0} />);
    expect(container).toHaveTextContent("No seats in this listing");
    expect(container).not.toHaveTextContent("0 of 0");
    rerender(<SeatBar current={9} max={30} remaining={21} size="sm" />);
    expect(container).toHaveTextContent("21 of 30 open 9 enrolled");
  });
});

describe("RatingSummary", () => {
  const RMP = "https://www.ratemyprofessors.com/professor/123456";

  it("shows the rating, count, the sync date as text, and the source once, as a safe link", () => {
    render(
      <RatingSummary
        status="matched"
        avgRating={3.66}
        numRatings={21}
        asOf="2026-09-30T13:00:00Z"
        url={RMP}
        instructorName="Daniel Aldridge"
        timeZone="America/New_York"
      />,
      { wrapper: TooltipProvider },
    );
    expect(screen.getByText("3.7")).toBeInTheDocument();
    expect(screen.getByText("21 ratings for Daniel Aldridge")).toBeInTheDocument();
    // The date is printed, not hidden in a hover/focus tooltip (phones can see it).
    const asOf = screen.getByText("as of Sep 30, 2026");
    expect(asOf).toBeVisible();
    expect(asOf.closest(".sr-only")).toBeNull();
    // One provenance line: the date, then the source named once as the profile link (no tag beside a link).
    const line = screen.getByTestId("rating-source");
    expect(seenText(line)).toBe("as of Sep 30, 2026 · RateMyProfessors");
    const link = screen.getByRole("link", {
      name: "Source: RateMyProfessors, Daniel Aldridge’s page (opens in a new tab)",
    });
    expect(link).toHaveAttribute("data-source", "ratemyprofessors");
    expect(link).toHaveAttribute("href", RMP);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(line.querySelectorAll("[data-source]")).toHaveLength(1);
    // A 44px target on phones.
    expect(link).toHaveClass("min-h-11");
  });

  it("renders nothing, or a quiet 'No rating', without a match", () => {
    for (const status of ["unmatched", "staff", "disabled", "review"] as const) {
      const { container, unmount } = render(
        <RatingSummary status={status} avgRating={4.2} numRatings={12} />,
      );
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
    const { rerender } = render(<RatingSummary status="staff" empty="quiet" />);
    expect(screen.getByText("No rating")).toBeInTheDocument();
    rerender(<RatingSummary status="matched" avgRating={4} numRatings={0} empty="quiet" />);
    expect(screen.getByText("No ratings yet")).toBeInTheDocument();
  });

  it("adds the difficulty, 'would take again' and the most common tags, labelled and in plain words", () => {
    const { container } = render(
      <RatingSummary
        status="matched"
        avgRating={3.66}
        numRatings={21}
        avgDifficulty={2.6}
        wouldTakeAgainPct={66.6667}
        topTags={[
          { tag: "Participation matters", count: 12 },
          { tag: "Get ready to read", count: 9 },
          { tag: "Caring", count: 8 },
          { tag: "Respected", count: 7 },
        ]}
        tagRatingsCounted={21}
        tagsAsOf="2026-10-25T10:00:00Z"
        asOf="2026-09-30T13:00:00Z"
        url={RMP}
        instructorName="Daniel Aldridge"
        timeZone="America/New_York"
      />,
    );
    const block = container.firstElementChild!;
    expect(seenText(block)).toBe(
      "3.7 / 5 21 ratings for Daniel Aldridge · Difficulty 2.6 of 5 · 67% would take again " +
        "Most common tags (from 21 ratings, as of Oct 25, 2026): Participation matters (12), " +
        "Get ready to read (9), Caring (8) as of Sep 30, 2026 · RateMyProfessors",
    );
    // The two numbers out of 5 are told apart: "Rating" is read out, "Difficulty" is printed.
    expect(spokenText(block)).toContain(
      "Rating 3.7 out of 5 21 ratings for Daniel Aldridge, Difficulty 2.6 of 5, 67% would take again " +
        "Most common tags (from 21 ratings, as of Oct 25, 2026): Participation matters (12 ratings), " +
        "Get ready to read (9 ratings), Caring (8 ratings) as of Sep 30, 2026, " +
        "Source: RateMyProfessors",
    );
    expect(
      screen.getByRole("link", {
        name: "Source: RateMyProfessors, Daniel Aldridge’s page (opens in a new tab)",
      }),
    ).toBeVisible();
    // The source is said once: no "via" on the tags line, no tag beside the link.
    expect(seenText(block).match(/RateMyProfessors/g)).toHaveLength(1);
    // Sentence case text, no chips or boxes for the new parts.
    const tags = screen.getByTestId("rating-tags");
    expect(tags.tagName).toBe("P");
    expect(tags.querySelector("[class*=border], [class*=uppercase]")).toBeNull();
  });

  it("prints each date once: the tags line leaves out a date the provenance line already shows", () => {
    const props = {
      status: "matched" as const,
      avgRating: 4.5,
      numRatings: 8,
      topTags: [{ tag: "Amazing lectures", count: 4 }],
      tagRatingsCounted: 8,
      url: RMP,
      instructorName: "Matt Samson",
      nameShown: true,
      timeZone: "America/New_York",
    };
    // Counted the evening of the roster sync's day in Davidson (already the next day in UTC): one date.
    const { container, rerender } = render(
      <RatingSummary {...props} tagsAsOf="2026-10-23T02:30:00Z" asOf="2026-10-22T13:00:00Z" />,
    );
    expect(seenText(container)).toBe(
      "4.5 / 5 8 ratings Most common tags (from 8 ratings): Amazing lectures (4) " +
        "as of Oct 22, 2026 · RateMyProfessors",
    );
    expect(seenText(container).match(/Oct 22, 2026/g)).toHaveLength(1);
    expect(spokenText(screen.getByTestId("rating-tags"))).toBe(
      "Most common tags (from 8 ratings): Amazing lectures (4 ratings)",
    );
    // Another day: the tags keep their own date.
    rerender(
      <RatingSummary {...props} tagsAsOf="2026-10-25T10:00:00Z" asOf="2026-10-22T13:00:00Z" />,
    );
    expect(seenText(screen.getByTestId("rating-tags"))).toBe(
      "Most common tags (from 8 ratings, as of Oct 25, 2026): Amazing lectures (4)",
    );
    // No roster date to print below: the tags line keeps its date.
    rerender(<RatingSummary {...props} tagsAsOf="2026-10-22T13:00:00Z" asOf={null} />);
    expect(seenText(container)).toBe(
      "4.5 / 5 8 ratings Most common tags (from 8 ratings, as of Oct 22, 2026): Amazing lectures (4) " +
        "RateMyProfessors",
    );
  });

  it("leaves out what RMP does not have", () => {
    const { container, rerender } = render(
      <RatingSummary
        status="matched"
        avgRating={4}
        numRatings={3}
        avgDifficulty={null}
        wouldTakeAgainPct={null}
        topTags={[]}
        tagRatingsCounted={3}
      />,
    );
    expect(seenText(container)).toBe("4.0 / 5 3 ratings RateMyProfessors");
    // No profile link: the source in words all the same, for screen readers too.
    expect(screen.queryByRole("link")).toBeNull();
    expect(spokenText(container)).toContain("Source: RateMyProfessors");
    rerender(
      <RatingSummary
        status="matched"
        avgRating={4}
        numRatings={3}
        avgDifficulty={0}
        wouldTakeAgainPct={0}
      />,
    );
    // 0 is not a difficulty (RMP's scale is 1-5), but 0% would take again is an answer.
    expect(seenText(container)).toBe("4.0 / 5 3 ratings · 0% would take again RateMyProfessors");
  });

  it("shows tags only from 3 counted ratings, only those used twice, at most three", () => {
    const topTags = [
      { tag: "Caring", count: 5 },
      { tag: "Hilarious", count: 2 },
      { tag: "Respected", count: 2 },
      { tag: "Tough grader", count: 2 },
      { tag: "Test heavy", count: 1 },
    ];
    expect(shownTags(topTags, 10).map((t) => t.tag)).toEqual(["Caring", "Hilarious", "Respected"]);
    expect(shownTags(topTags, 2)).toEqual([]);
    expect(shownTags([{ tag: "Caring", count: 1 }], 10)).toEqual([]);
    expect(shownTags(undefined, 10)).toEqual([]);
    const { rerender } = render(
      <RatingSummary
        status="matched"
        avgRating={4}
        numRatings={2}
        topTags={[{ tag: "Caring", count: 2 }]}
        tagRatingsCounted={2}
      />,
    );
    expect(screen.queryByTestId("rating-tags")).toBeNull();
    rerender(
      <RatingSummary
        status="matched"
        avgRating={4}
        numRatings={3}
        topTags={[{ tag: "Caring", count: 2 }]}
        tagRatingsCounted={3}
      />,
    );
    // Without a count date, the line still says how many ratings it is from.
    expect(seenText(screen.getByTestId("rating-tags"))).toBe(
      "Most common tags (from 3 ratings): Caring (2)",
    );
  });

  it("shows difficulty and would take again only from 3 ratings; the rating itself from 1", () => {
    const props = {
      status: "matched" as const,
      avgRating: 1.2,
      avgDifficulty: 1,
      wouldTakeAgainPct: 0,
      topTags: [{ tag: "Caring", count: 2 }],
      instructorName: "Bryan Thurtle-Schmidt",
      nameShown: true,
    };
    const { container, rerender } = render(
      <RatingSummary {...props} numRatings={2} tagRatingsCounted={2} />,
    );
    // Two ratings: "0% would take again" or "Difficulty 1.0" would be about two students.
    expect(seenText(container)).toBe("1.2 / 5 2 ratings RateMyProfessors");
    rerender(<RatingSummary {...props} numRatings={3} tagRatingsCounted={3} />);
    expect(seenText(container)).toBe(
      "1.2 / 5 3 ratings · Difficulty 1.0 of 5 · 0% would take again " +
        "Most common tags (from 3 ratings): Caring (2) RateMyProfessors",
    );
    expect(MIN_DETAIL_RATINGS).toBe(3);
  });

  it("keeps the name for screen readers only when the caller already shows it", () => {
    const { container } = render(
      <RatingSummary
        status="matched"
        avgRating={4}
        numRatings={5}
        instructorName="Katy Williams"
        nameShown
      />,
    );
    expect(seenText(container)).toBe("4.0 / 5 5 ratings RateMyProfessors");
    expect(spokenText(container)).toContain("5 ratings for Katy Williams");
  });

  it("never renders a non-RMP link", () => {
    render(
      <RatingSummary
        status="matched"
        avgRating={4.6}
        numRatings={1}
        url="https://evil.example/rmp"
      />,
    );
    expect(screen.getByText("1 rating")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(safeRmpUrl("javascript:alert(1)")).toBeNull();
    expect(safeRmpUrl("http://www.ratemyprofessors.com/professor/1")).toBeNull();
    expect(safeRmpUrl("https://www.ratemyprofessors.com.evil.example/")).toBeNull();
    expect(safeRmpUrl(RMP)).toBe(RMP);
  });
});
