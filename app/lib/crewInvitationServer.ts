import "server-only";

import { apiFailure } from "./memberRequestServer";
import { noteFailure } from "./siteErrorsServer";

/** What the captain reads when the database does not send an invitation. */
export function invitationFailure(error: { code?: string; message: string }) {
  const { code = "", message } = error;
  if (code === "42501") {
    return apiFailure(
      "Inviting crew is paused. Please contact BlueDeck.",
      403,
      "invitations_paused",
    );
  }
  if (code === "BD001") {
    return apiFailure(
      "This person declined an invitation to this yacht within the last 7 days. You can invite them again later.",
      409,
      "recently_declined",
    );
  }
  if (code === "BD002") {
    return apiFailure(
      "You blocked this person. Remove the block in Settings first.",
      409,
      "blocked",
    );
  }
  if (code === "P0002") {
    return apiFailure(
      "No BlueDeck crew profile has this Crew ID.",
      404,
      "crew_id_not_found",
    );
  }
  if (code === "23505") {
    return apiFailure(
      "This person is already on board or has an invitation waiting.",
      409,
      "already_invited",
    );
  }
  if (code === "54000" && message.includes("50 pending")) {
    return apiFailure(
      "50 invitations are waiting for an answer on this yacht. Cancel some of them first.",
      409,
      "too_many_waiting",
    );
  }
  if (code === "54000" && message.includes("at most 200")) {
    return apiFailure(
      "This yacht has reached 200 stored invitations. Please contact BlueDeck.",
      409,
      "invitation_storage",
    );
  }
  if (code === "54000") {
    return apiFailure(
      "You have sent many invitations today. Please try again tomorrow.",
      429,
      "invitation_limit",
    );
  }
  if (["22023", "23514", "P0001"].includes(code)) {
    return apiFailure(
      "This person cannot be invited right now. Check the Crew ID or email address.",
      400,
      "not_eligible",
    );
  }
  noteFailure("yacht", "invitation_not_sent", error);
  return apiFailure("The invitation could not be sent. Please try again.", 500);
}
