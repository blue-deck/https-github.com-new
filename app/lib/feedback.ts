// Shared feedback for the whole site: short notices and yes/no questions.
// Any browser code can call notify or confirmAction; FeedbackHost draws them.

export type NoticeTone = "success" | "error" | "info";

export type Notice = {
  id: number;
  message: string;
  tone: NoticeTone;
};

export type ConfirmationRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** danger is for removing or ending something. */
  tone?: "danger" | "default";
};

export type FeedbackState = {
  notices: readonly Notice[];
  confirmation: (ConfirmationRequest & { id: number }) | null;
};

const maximumNotices = 3;
const emptyState: FeedbackState = { notices: [], confirmation: null };
const listeners = new Set<() => void>();

let state = emptyState;
let nextId = 1;
let answerConfirmation: ((confirmed: boolean) => void) | null = null;

function setState(next: FeedbackState) {
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeFeedback(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getFeedbackState() {
  return state;
}

export function getServerFeedbackState() {
  return emptyState;
}

function addNotice(tone: NoticeTone, message: string) {
  const text = message.trim();
  if (!text) return;
  // Repeating a message restarts it instead of stacking copies.
  const others = state.notices.filter(
    (notice) => notice.message !== text || notice.tone !== tone,
  );
  setState({
    ...state,
    notices: [...others, { id: nextId++, message: text, tone }].slice(
      -maximumNotices,
    ),
  });
}

export const notify = {
  success: (message: string) => addNotice("success", message),
  error: (message: string) => addNotice("error", message),
  info: (message: string) => addNotice("info", message),
};

export function dismissNotice(id: number) {
  if (!state.notices.some((notice) => notice.id === id)) return;
  setState({
    ...state,
    notices: state.notices.filter((notice) => notice.id !== id),
  });
}

/** Asks the user and resolves true only when they confirm. */
export function confirmAction(request: ConfirmationRequest) {
  answerConfirmation?.(false);
  return new Promise<boolean>((resolve) => {
    answerConfirmation = resolve;
    setState({ ...state, confirmation: { ...request, id: nextId++ } });
  });
}

export function settleConfirmation(confirmed: boolean) {
  const answer = answerConfirmation;
  answerConfirmation = null;
  if (state.confirmation) setState({ ...state, confirmation: null });
  answer?.(confirmed);
}
