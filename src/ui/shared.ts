/** Small DOM + formatting helpers shared by all modules. All user-facing strings are English. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, className?: string, text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function div(className?: string, text?: string): HTMLDivElement {
  return el('div', className, text);
}

export function panel(title: string): { root: HTMLDivElement; body: HTMLDivElement } {
  const root = div('panel');
  root.appendChild(el('h3', 'panel-title', title));
  const body = div();
  root.appendChild(body);
  return { root, body };
}

export function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Builds an interactive quiz block (Predict Before Execution / Mistake Detector). */
export function buildQuiz(
  quiz: { kind: 'predict' | 'mistake'; question: string; options: string[]; answerIndex: number; explain: string },
): HTMLElement | null {
  if (!quiz.options.length) return null;
  const q = div('quiz');
  q.appendChild(div('quiz-question', quiz.question));
  const opts = div('quiz-options');
  const feedback = div('quiz-feedback');
  let answered = false;
  quiz.options.forEach((opt, i) => {
    const b = el('button', 'quiz-option', opt);
    b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      if (i === quiz.answerIndex) {
        b.classList.add('correct');
        feedback.textContent = `Correct — ${quiz.explain}`;
        feedback.className = 'quiz-feedback good';
      } else {
        b.classList.add('wrong');
        feedback.textContent = `Not quite. ${quiz.explain}`;
        feedback.className = 'quiz-feedback bad';
      }
    });
    opts.appendChild(b);
  });
  q.append(opts, feedback);
  return q;
}
