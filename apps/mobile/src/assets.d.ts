/** A picture is a number the bundler gives, whatever its size on disk. */
declare module '*.png' {
  const picture: number
  export default picture
}
