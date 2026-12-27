/** What concerns this organisation, and what concerns the account whichever one is open. */
export const about = (organisationId: string) =>
  `organisation_id.eq.${organisationId},organisation_id.is.null`;
