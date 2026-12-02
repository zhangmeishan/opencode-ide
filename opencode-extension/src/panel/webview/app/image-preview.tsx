import React from "react"

export type PreviewImage = {
  src: string
  name: string
}

type ImagePreviewOverlayProps = {
  image: PreviewImage
  onClose: () => void
  onContextMenu: React.MouseEventHandler<HTMLImageElement>
}

export function ImagePreviewOverlay({
  image,
  onClose,
  onContextMenu,
}: ImagePreviewOverlayProps) {
  return (
    <div className="oc-imagePreviewOverlay" onClick={onClose}>
      <div className="oc-imagePreviewContent" onClick={(event) => event.stopPropagation()}>
        <img
          src={image.src}
          alt={image.name}
          className="oc-imagePreviewImg"
          onContextMenu={onContextMenu}
        />
        <button
          type="button"
          className="oc-imagePreviewClose"
          aria-label="Close preview"
          onClick={onClose}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4L12 12M12 4L4 12" /></svg>
        </button>
      </div>
    </div>
  )
}

export async function saveImageFromPreview(src: string, name: string) {
  if (src.startsWith("data:image/")) {
    downloadImage(src, name)
    return
  }
  const url = URL.createObjectURL(await readImage(src))
  try {
    downloadImage(url, name)
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function downloadImage(src: string, name: string) {
  const link = document.createElement("a")
  link.href = src
  link.download = name
  link.rel = "noopener"
  document.body.append(link)
  try { link.click() } finally { link.remove() }
}

export async function copyImageToClipboard(src: string) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("Image clipboard is not available")
  }

  // Start the write in the user's click; loading and conversion can finish afterwards.
  await navigator.clipboard.write([new ClipboardItem({ "image/png": readImage(src).then(toPng) })])
}

async function readImage(src: string) {
  const response = await fetch(src, { credentials: "omit", referrerPolicy: "no-referrer" })
  if (!response.ok) throw new Error("Image is unavailable")
  const blob = await response.blob()
  if (!blob.type.startsWith("image/")) throw new Error("Expected an image")
  return blob
}

async function toPng(blob: Blob) {
  if (blob.type === "image/png") return blob
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Could not render image")
    context.drawImage(image, 0, 0)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(png => png ? resolve(png) : reject(new Error("Could not encode image")), "image/png")
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
