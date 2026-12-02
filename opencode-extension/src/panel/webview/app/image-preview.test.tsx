import assert from "node:assert/strict"
import { describe, test } from "node:test"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { ImagePreviewOverlay } from "./image-preview"

describe("ImagePreviewOverlay", () => {
  test("renders the preview without duplicate host menu metadata or persistent action buttons", () => {
    const html = renderToStaticMarkup(
      <ImagePreviewOverlay
        image={{ src: "data:image/png;base64,abc123", name: "screen.png" }}
        onClose={() => {}}
        onContextMenu={() => {}}
      />,
    )

    assert.doesNotMatch(html, /data-vscode-context/)
    assert.equal(html.includes('aria-label="Copy image screen.png"'), false)
    assert.equal(html.includes('aria-label="Save image screen.png"'), false)
    assert.equal(html.includes('src="data:image/png;base64,abc123"'), true)
  })
})
