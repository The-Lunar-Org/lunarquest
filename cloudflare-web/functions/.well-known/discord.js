export async function onRequest() {
  return new Response("dh=c24652dd8cc1c44622c143ac083c5ee098914a69", {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "access-control-allow-origin": "*"
    }
  });
}
