"use client";

import { useEffect } from "react";

export function RevealOnScroll() {
  useEffect(() => {
    document.documentElement.classList.add("reveal-ready");

    const observed = new WeakSet<HTMLElement>();
    let observer: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              entry.target.classList.add("is-visible");
              observer?.unobserve(entry.target);
            });
          },
          { threshold: 0.12, rootMargin: "0px 0px -40px" },
        );
    }

    const reveal = (element: HTMLElement) => {
      if (observed.has(element)) return;
      observed.add(element);
      const delay = Number(element.dataset.revealDelay || 0);
      if (Number.isFinite(delay) && delay > 0) {
        element.style.transitionDelay = `${delay}ms`;
      }
      if (observer) observer.observe(element);
      else element.classList.add("is-visible");
    };

    const revealWithin = (root: HTMLElement) => {
      if (root.matches("[data-reveal]")) reveal(root);
      root.querySelectorAll<HTMLElement>("[data-reveal]").forEach(reveal);
    };

    revealWithin(document.body);

    const mutations = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) revealWithin(node);
        });
      });
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer?.disconnect();
      mutations.disconnect();
    };
  }, []);

  return null;
}
