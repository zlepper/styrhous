// `@sveltejs/enhanced-img` only types imports that end in `?enhanced`.
declare module '*&enhanced' {
  import type { Picture } from '@sveltejs/enhanced-img';

  const picture: Picture;
  export default picture;
}
