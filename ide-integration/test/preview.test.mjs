import assert from "node:assert/strict"
import { test } from "node:test"
import { renderPreview } from "../src/preview.cjs"

test("text output renders as text even when it contains HTML", () => {
  const html = renderPreview("result.json", Buffer.from('{"value":"<script>alert(1)</script>"}'))
  assert.match(html, /<pre>.*&lt;script&gt;alert\(1\)&lt;\/script&gt;.*<\/pre>/)
  assert.doesNotMatch(html, /<script>/)
})

test("previews use safe image types and do not embed unknown binary files", () => {
  assert.match(renderPreview("graph.PNG", Buffer.from([0, 1, 2])), /src="data:image\/png;base64,AAEC"/)
  assert.match(renderPreview("program.exe", Buffer.from([0, 1, 2])), /不支持/)
  assert.match(renderPreview("result.log", Buffer.alloc(6 * 1024 * 1024, 65)), /过大/)
})

test("HTML reports retain their layout and standards mode inside a sandbox", () => {
  const html = renderPreview("report.html", Buffer.from('<!doctype html><style>table { color: red }</style><table><tr><td>42</td></tr></table>'))
  assert.match(html, /<iframe[^>]+ sandbox /)
  assert.match(html, /srcdoc="&lt;!doctype html&gt;&lt;meta/)
  assert.match(html, /&lt;style&gt;table \{ color: red \}&lt;\/style&gt;/)
  assert.match(html, /default-src &\#39;none&\#39;/)
})

test("Markdown previews render headings, tables, lists and code without executing embedded HTML", () => {
  const markdown = Buffer.from("# Report\n\n- **Total**\n\n| Metric |\n| --- |\n| 42 |\n\n```js\nlet x = 1\n```\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))")
  for (const name of ["README.MD", "report.markdown"]) {
    const html = renderPreview(name, markdown)
    assert.match(html, /<h1>Report<\/h1>/)
    assert.match(html, /<li><strong>Total<\/strong><\/li>/)
    assert.match(html, /<table>[\s\S]+<td>42<\/td>/)
    assert.match(html, /<pre><code class="language-js">let x = 1/)
    assert.doesNotMatch(html, /<script>|href="javascript:/)
  }
})
