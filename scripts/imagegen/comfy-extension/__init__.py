# Interya studio, installed by `npm run imagegen:ui` (scripts/imagegen/ui.mjs):
# - web/interya.js opens the "Interya - Place a product" workflow when ComfyUI starts on an
#   empty or stock canvas;
# - "Trim to the product", that ComfyUI lacks: the batch (place.mjs) sizes a product by its
#   visible width, without the empty border a cutout keeps, and the page must do the same or the
#   product comes out smaller than its true size;
# - "Product on an angled wall": the product bent onto a wall seen at an angle, at its true size,
#   from the line the wall page gives (wallpick.mjs). The same maths as sizing.mjs quadFor and
#   perspective.mjs warp; `npm run imagegen:ui` checks both give the same picture.
import json

import comfy.utils
import torch
import torch.nn.functional as F

WEB_DIRECTORY = "./web"


class InteryaTrimToProduct:
    """Crops a picture and its mask to where the mask shows the product."""

    CATEGORY = "Interya"
    FUNCTION = "trim"
    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("image", "mask")
    DESCRIPTION = "Crops the picture and its mask to the product's visible bounds, as the batch does before sizing it."

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
                "mask": ("MASK", {"tooltip": "1 where the product is"}),
                # sharp's trim() in the batch: 10 of 255
                "threshold": ("FLOAT", {"default": 10 / 255, "min": 0.0, "max": 1.0, "step": 0.01}),
            }
        }

    def trim(self, image, mask, threshold):
        h, w = image.shape[1], image.shape[2]
        m = mask if mask.dim() == 3 else mask.unsqueeze(0)
        if m.shape[1:] != (h, w):
            # a background remover may answer at another size
            m = F.interpolate(m.unsqueeze(1), size=(h, w), mode="bilinear", align_corners=False).squeeze(1)
        seen = (m[0] > threshold).nonzero()
        if seen.numel() == 0:
            raise ValueError("no product found in the mask: is the cutout empty, or the wrong switch set?")
        top, left = seen.min(0).values.tolist()
        bottom, right = (seen.max(0).values + 1).tolist()
        return (image[:, top:bottom, left:right, :], m[:, top:bottom, left:right])


def _homography(src, dst):
    """3 x 3 matrix taking each src corner to its dst corner (as perspective.mjs homography)"""
    rows, rhs = [], []
    for (x, y), (u, v) in zip(src, dst):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        rhs.append(u)
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        rhs.append(v)
    h = torch.linalg.solve(torch.tensor(rows, dtype=torch.float64), torch.tensor(rhs, dtype=torch.float64))
    return torch.cat([h, torch.ones(1, dtype=torch.float64)]).reshape(3, 3)


def _project(H, x, y):
    w = H[2, 0] * x + H[2, 1] * y + H[2, 2]
    return (H[0, 0] * x + H[0, 1] * y + H[0, 2]) / w, (H[1, 0] * x + H[1, 1] * y + H[1, 2]) / w


def quad_for(wall, room_w, room_h, out_w, out_h, w_cm, cut_w, cut_h):
    """the piece's four corners on the output picture (as sizing.mjs quadFor)"""
    keep_w = min(room_w, room_h * out_w / out_h)
    keep_h = min(room_h, room_w * out_h / out_w)
    off_x, off_y = (room_w - keep_w) / 2, (room_h - keep_h) / 2
    s = out_w / keep_w
    wall_w, wall_h = wall["wall"]["cm"]
    to = [((fx * room_w - off_x) * s, (fy * room_h - off_y) * s) for fx, fy in wall["wall"]["corners"]]
    H = _homography([(0, 0), (wall_w, 0), (wall_w, wall_h), (0, wall_h)], to)
    h_cm = w_cm * cut_h / cut_w
    cx, cy = wall["hang"][0] * wall_w, wall["hang"][1] * wall_h
    corners = [(cx - w_cm / 2, cy - h_cm / 2), (cx + w_cm / 2, cy - h_cm / 2), (cx + w_cm / 2, cy + h_cm / 2), (cx - w_cm / 2, cy + h_cm / 2)]
    quad = [tuple(float(v) for v in _project(H, x, y)) for x, y in corners]
    if not all(0 <= x <= out_w and 0 <= y <= out_h for x, y in quad):
        raise ValueError(f"a {w_cm} cm piece hung at {wall['hang']} of this wall does not fit in the picture: click its centre elsewhere on the wall page")
    return quad


class InteryaOnWall:
    """The product bent onto a wall seen at an angle, on a transparent canvas the picture's size."""

    CATEGORY = "Interya"
    FUNCTION = "place"
    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("image", "mask")
    DESCRIPTION = "Bends the product onto the wall described by the wall page, at its true width, as the batch does."

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE", {"tooltip": "the product, trimmed to it"}),
                "mask": ("MASK", {"tooltip": "1 where the product is"}),
                "room": ("IMAGE", {"tooltip": "the room photo as loaded: the wall's corners are fractions of it"}),
                "wall": ("STRING", {"multiline": True, "tooltip": "the line the wall page gives"}),
                "width_cm": ("FLOAT", {"default": 60.0, "min": 1.0, "max": 1000.0, "step": 0.5}),
                "width": ("INT", {"default": 912, "min": 64, "max": 8192}),
                "height": ("INT", {"default": 1136, "min": 64, "max": 8192}),
            }
        }

    def place(self, image, mask, room, wall, width_cm, width, height):
        try:
            w = json.loads(wall)
            assert len(w["wall"]["corners"]) == 4 and len(w["wall"]["cm"]) == 2 and len(w["hang"]) == 2
        except Exception as e:
            raise ValueError("paste the whole line the wall page gives (npm run imagegen -- wall --room photo.png)") from e
        _, ih, iw, _ = image.shape
        quad = quad_for(w, room.shape[2], room.shape[1], width, height, width_cm, iw, ih)
        # shrink first to about the size it takes on the wall, then bend (as layerOnWall)
        side = max(((quad[1][0] - quad[0][0]) ** 2 + (quad[1][1] - quad[0][1]) ** 2) ** 0.5, ((quad[2][0] - quad[3][0]) ** 2 + (quad[2][1] - quad[3][1]) ** 2) ** 0.5)
        sw = max(8, round(side))
        sh = max(1, round(ih * sw / iw))
        m = mask if mask.dim() == 3 else mask.unsqueeze(0)
        rgba = torch.cat([image[0].permute(2, 0, 1), m[:1]], 0).unsqueeze(0).float()
        # Lanczos, as sharp's resize in the batch: bilinear here left a detailed painting 7.5 of 255
        # away from the batch's (21 Dec 2026)
        rgba = comfy.utils.lanczos(rgba, sw, sh).clamp(0, 1)
        # premultiplied, so the edges do not darken
        pre = torch.cat([rgba[:, :3] * rgba[:, 3:], rgba[:, 3:]], 1)
        back = torch.linalg.inv(_homography([(0, 0), (sw, 0), (sw, sh), (0, sh)], quad))
        ys, xs = torch.meshgrid(torch.arange(height, dtype=torch.float64) + 0.5, torch.arange(width, dtype=torch.float64) + 0.5, indexing="ij")
        sx, sy = _project(back, xs, ys)
        grid = torch.stack([sx / sw * 2 - 1, sy / sh * 2 - 1], -1).unsqueeze(0).float()
        out = F.grid_sample(pre, grid, mode="bilinear", padding_mode="zeros", align_corners=False)[0]
        a = out[3]
        rgb = torch.where(a > 0, out[:3] / a.clamp(min=1e-6), torch.zeros_like(out[:3])).clamp(0, 1)
        return (rgb.permute(1, 2, 0).unsqueeze(0), a.unsqueeze(0))


NODE_CLASS_MAPPINGS = {"InteryaTrimToProduct": InteryaTrimToProduct, "InteryaOnWall": InteryaOnWall}
NODE_DISPLAY_NAME_MAPPINGS = {
    "InteryaTrimToProduct": "Trim to the product (Interya)",
    "InteryaOnWall": "Product on an angled wall (Interya)",
}
