/**
 * What costs money each time, because it uses Claude. Off for now (agreed): each says "Coming
 * soon" and can be asked for. Set `ready` to true to turn one on.
 */

/** The app searching the web for ideas itself; meanwhile the sheet links to recipe sites. */
export const onlineIdeas = { ready: false };
/** Reading a recipe from a photo of a cookbook page. */
export const cookbookPhotos = { ready: false };
