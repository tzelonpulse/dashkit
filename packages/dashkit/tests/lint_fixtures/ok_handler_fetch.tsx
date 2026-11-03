export function HandlerFetch() {
  function onOpen() {
    void fetch('/admin/posts/rel/author')
  }
  return (
    <button type="button" onClick={onOpen}>
      Open
    </button>
  )
}
