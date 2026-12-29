import { useEffect, useState, type KeyboardEvent } from "react";

const approaches = [
  {
    title: "Psychodynamic",
    content: (
      <>
        <p className="site-reading">
          Psychodynamic work pays attention to the parts of experience that are active but not always obvious.
          These can include old conflicts, defences, shame, desire, anger, avoidance, and familiar forms of
          coping that keep recurring even when they no longer fit.
        </p>
        <p className="site-reading">
          The work is not about forcing a tidy explanation onto your life. It is about understanding what sits
          beneath the visible problem, including the feelings, protections, and expectations that can operate
          unconsciously and shape how you relate to yourself, to other people, and to the work between us.
        </p>
      </>
    ),
  },
  {
    title: "Attachment",
    content: (
      <>
        <p className="site-reading">
          Attachment work looks at how you learned to manage closeness, distance, dependence, trust, and
          self-protection. These early lessons can keep shaping adult relationships, often through strategies
          that once helped you stay safe or connected, but now create strain.
        </p>
        <p className="site-reading">
          This can include how you manage conflict, jealousy, rupture, repair, need, withdrawal, people-pleasing,
          or the fear of being too much. The point is to understand the strategy before trying to change the strategy.
        </p>
      </>
    ),
  },
  {
    title: "Integrative",
    content: (
      <>
        <p className="site-reading">
          Integrative counselling recognises that people are complicated and no single theory explains everything.
          A problem may involve old relational learning, current stress, shame, grief, desire, avoidance, nervous
          system responses, identity, or the reality of the situation you are living inside.
        </p>
        <p className="site-reading">
          Working integratively means we can move between these levels without losing the thread. I may draw on
          psychodynamic, attachment, trauma-informed, relational, practical, or skills-based ideas, but the focus
          stays on what is useful for understanding you and supporting meaningful change.
        </p>
      </>
    ),
  },
];

function tabId(index: number) {
  return `approach-tab-${index}`;
}

function panelId(index: number) {
  return `approach-panel-${index}`;
}

export default function ApproachTabs() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [orientation, setOrientation] = useState<"horizontal" | "vertical">();
  const enhanced = orientation !== undefined;

  // The generated page and first render show every explanation under its own heading.
  useEffect(() => {
    const horizontal = window.matchMedia("(700px < width <= 1040px)");
    const updateOrientation = () => setOrientation(horizontal.matches ? "horizontal" : "vertical");
    updateOrientation();
    horizontal.addEventListener("change", updateOrientation);
    return () => horizontal.removeEventListener("change", updateOrientation);
  }, []);

  useEffect(() => {
    // ScrollToTop focuses the linked heading before the tabs collapse the content above it.
    const target = document.activeElement;
    if (enhanced && target?.id === "issues-i-work-with") {
      target.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [enhanced]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const lastIndex = approaches.length - 1;
    let nextIndex: number;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = index === lastIndex ? 0 : index + 1;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = index === 0 ? lastIndex : index - 1;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = lastIndex;
        break;
      default:
        return;
    }

    event.preventDefault();
    setActiveIndex(nextIndex);
    document.getElementById(tabId(nextIndex))?.focus();
  }

  return (
    <div className="working-tabs">
      {enhanced && (
        <div
          className="working-tabs__list"
          role="tablist"
          aria-label="Counselling approach"
          aria-orientation={orientation}
        >
          {approaches.map(({ title }, index) => (
            <button
              key={title}
              id={tabId(index)}
              type="button"
              role="tab"
              aria-controls={panelId(index)}
              aria-selected={index === activeIndex}
              tabIndex={index === activeIndex ? 0 : -1}
              onClick={() => setActiveIndex(index)}
              onKeyDown={event => handleKeyDown(event, index)}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {approaches.map(({ title, content }, index) => (
        <div
          key={title}
          className="working-tabs__panel"
          id={panelId(index)}
          role={enhanced ? "tabpanel" : undefined}
          aria-labelledby={enhanced ? tabId(index) : undefined}
          tabIndex={enhanced ? 0 : undefined}
          hidden={enhanced && index !== activeIndex}
        >
          {!enhanced && <h3>{title}</h3>}
          {content}
        </div>
      ))}
    </div>
  );
}
