# Content moderation stance — Genesis AI images

## Current implementation

Genesis AI Image is a Beta feature powered by FLUX.2 Klein 4B through Cloudflare Workers AI. Prompts and selected reference images are sent to the Genesis image gateway only after the user accepts the separate image-data consent prompt.

The image gateway currently applies a narrow server-side prompt check for certain explicit sexual terms paired with references to minors. This is a limited guard, not a general-purpose moderation classifier. It does not guarantee that every unsuitable prompt or generated result will be detected. Users should inspect generated images before using or publishing them.

Generated images are labelled as AI in the Image Studio and Editor. Reference images are reduced on the device before transmission. The live camera stream and full video project are not uploaded by image generation.

## Remaining release work

Before a wider public release, Genesis still needs more comprehensive moderation for prompts, reference images and outputs, a reporting process, and a documented response procedure. Do not describe the current narrow prompt check as comprehensive moderation.

A generated image saved as a Studio environment is stored locally by default. Cloud-sync behaviour follows the user's account and storage settings.
