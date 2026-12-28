/** How many people can tell about these experiences. */
export function countExperienceReferences(
  experiences: ReadonlyArray<{ id?: unknown }>,
  references: ReadonlyArray<{ crew_experience_id?: unknown }>,
) {
  const known = new Set(experiences.map(({ id }) => id));
  return references.filter(
    ({ crew_experience_id: id }) => Boolean(id) && known.has(id),
  ).length;
}
