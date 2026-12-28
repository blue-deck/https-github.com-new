import "server-only";

const usualTime = 2_000;

/**
 * Sending a mail takes a moment. An address without an account gets none, and
 * its answer has to take just as long: otherwise the time tells which
 * addresses belong to a member.
 */
export async function evenAnswerTime<T>(work: () => Promise<T>): Promise<T> {
  const enough = new Promise((resolve) => setTimeout(resolve, usualTime));
  const answer = await work();
  await enough;
  return answer;
}
