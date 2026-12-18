export type CommentEmojiDefinition = {id:string;shortcode:string;label:string;imagePath:string;posterPath:string;enabled:boolean;sortOrder:number};
// Immutable IDs and versioned paths: retired artwork must remain available to history.
export const COMMENT_EMOJIS:CommentEmojiDefinition[] = [
 'frank-good-boy','max-f','chris-piano','sad-frank','locked-in-frank','shocked-kevin','max-shell',
 'dictator','excited-jeremy','punished-frank','brooksy-poo','happy-drew','hunrgy-max',
].map((id,sortOrder)=>({id,shortcode:id,label:id.replaceAll('-',' '),imagePath:`/emojis/v1/${id}.png`,posterPath:`/emojis/v1/thumb/${id}.webp`,enabled:true,sortOrder}));
export function findCommentEmoji(id:string|null|undefined){return COMMENT_EMOJIS.find(e=>e.id===id);}
export function emojiBody(id:string){const emoji=findCommentEmoji(id);if(!emoji?.enabled)throw new Error('This emoji is unavailable.');return `:${emoji.shortcode}:`;}
