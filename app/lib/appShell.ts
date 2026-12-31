/**
 * BlueDeck from the App Store is a window for this site (mobile/ios). A page
 * asks the app for what only an app can do, and the app tells the page what
 * happens outside of it. The app for Android is Chrome without its bars: a
 * page there does everything by itself.
 */

type Answers = {
  /** The page stands, and the picture in front of it can go. */
  ready: { with: object; answer: null };
  /** Whether notifications may be shown; `first` lets the app ask. */
  permission: { with: { first: boolean }; answer: NotificationPermission };
  /** Where they go for this device, and the keys they are sealed with. */
  address: { with: object; answer: AppAddress };
  /** No more notifications here. */
  forget: { with: object; answer: null };
  /** The number on the app. */
  count: { with: { count: number }; answer: null };
  /** Takes notifications off the screen: about one page, or all with "". */
  clear: { with: { link: string }; answer: null };
  /** Opens the settings of the device where they are allowed. */
  settings: { with: object; answer: null };
};

export type AppAddress = { address: string; p256dh: string; auth: string };

/** What the app tells the page. */
export type AppListener = {
  /** Something has arrived. True when it is being read this very moment. */
  news(link: string): boolean;
  /** Somebody tapped on a notification, or on a link in another app. */
  open(link: string, isNews: boolean): void;
};

type AppWindow = Window & {
  webkit?: {
    messageHandlers?: {
      bluedeck?: { postMessage(question: object): Promise<unknown> };
    };
  };
  bluedeck?: AppListener;
};

function app() {
  return (window as AppWindow).webkit?.messageHandlers?.bluedeck;
}

/** True in the app for iPhone and iPad. */
export function isInApp() {
  return Boolean(app());
}

export async function askApp<Name extends keyof Answers>(
  name: Name,
  more: Answers[Name]["with"] = {},
): Promise<Answers[Name]["answer"]> {
  const answer = await app()?.postMessage({ ...more, ask: name });
  return answer as Answers[Name]["answer"];
}

/** Lets the app talk to this page; the answer ends it again. */
export function listenToApp(listener: AppListener) {
  const page = window as AppWindow;
  page.bluedeck = listener;
  return () => {
    if (page.bluedeck === listener) delete page.bluedeck;
  };
}
