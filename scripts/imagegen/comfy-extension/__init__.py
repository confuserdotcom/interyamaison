# Interya studio, installed by `npm run imagegen:ui` (scripts/imagegen/ui.mjs):
# - web/interya.js opens the "Interya - Place a product" workflow when ComfyUI starts on an
#   empty or stock canvas;
# - one node, "Trim to the product", that ComfyUI lacks: the batch (place.mjs) sizes a product
#   by its visible width, without the empty border a cutout keeps, and the page must do the same
#   or the product comes out smaller than its true size.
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


NODE_CLASS_MAPPINGS = {"InteryaTrimToProduct": InteryaTrimToProduct}
NODE_DISPLAY_NAME_MAPPINGS = {"InteryaTrimToProduct": "Trim to the product (Interya)"}
