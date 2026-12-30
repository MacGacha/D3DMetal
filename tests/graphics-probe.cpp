// A real off-screen D3D11 clear/copy/readback. Does not create a swapchain,
// change display modes, require a game, or assume a particular adapter name.
#define INITGUID
#include <d3d11.h>
#include <dxgi1_4.h>
#include <cstdint>
#include <cstdio>
#include <cstdlib>

#define CHECK(expression) do { const HRESULT hr = (expression); if (FAILED(hr)) { \
    std::fprintf(stderr, "%s failed: 0x%08lx\n", #expression, static_cast<unsigned long>(hr)); \
    return 1; } } while (false)

int main() {
    ID3D11Device* device = nullptr;
    ID3D11DeviceContext* context = nullptr;
    D3D_FEATURE_LEVEL level{};
    CHECK(D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, nullptr, 0,
                            D3D11_SDK_VERSION, &device, &level, &context));
    IDXGIDevice* dxgi = nullptr;
    IDXGIAdapter* adapter = nullptr;
    CHECK(device->QueryInterface(IID_PPV_ARGS(&dxgi)));
    CHECK(dxgi->GetAdapter(&adapter));
    IDXGIAdapter3* modern = nullptr;
    if (SUCCEEDED(adapter->QueryInterface(IID_PPV_ARGS(&modern)))) {
        DXGI_QUERY_VIDEO_MEMORY_INFO memory{};
        CHECK(modern->QueryVideoMemoryInfo(0, DXGI_MEMORY_SEGMENT_GROUP_LOCAL, &memory));
        std::printf("local video memory budget %llu usage %llu\n", memory.Budget, memory.CurrentUsage);
        modern->Release();
    }
    DXGI_ADAPTER_DESC desc{};
    CHECK(adapter->GetDesc(&desc));
    std::printf("adapter %04x:%04x feature %x\n", desc.VendorId, desc.DeviceId, level);
    adapter->Release();
    dxgi->Release();
    D3D11_TEXTURE2D_DESC image{};
    // Non-power-of-two width exercises the staging surface's row pitch.
    image.Width = 137;
    image.Height = 79;
    image.MipLevels = image.ArraySize = image.SampleDesc.Count = 1;
    image.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    image.BindFlags = D3D11_BIND_RENDER_TARGET;
    ID3D11Texture2D *color = nullptr, *readback = nullptr;
    CHECK(device->CreateTexture2D(&image, nullptr, &color));
    ID3D11RenderTargetView* target = nullptr;
    CHECK(device->CreateRenderTargetView(color, nullptr, &target));
    image.Usage = D3D11_USAGE_STAGING;
    image.BindFlags = 0;
    image.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    CHECK(device->CreateTexture2D(&image, nullptr, &readback));
    for (unsigned frame = 0; frame < 32; ++frame) {
        const std::uint8_t expected[] = {std::uint8_t(frame * 7), 161, std::uint8_t(255 - frame * 5), 255};
        float rgba[4];
        for (int c = 0; c < 4; ++c) rgba[c] = expected[c] / 255.0f;
        context->ClearRenderTargetView(target, rgba);
        context->CopyResource(readback, color);
        D3D11_MAPPED_SUBRESOURCE pixels{};
        CHECK(context->Map(readback, 0, D3D11_MAP_READ, 0, &pixels));
        for (unsigned y = 0; y < image.Height; ++y) {
            auto* row = static_cast<const std::uint8_t*>(pixels.pData) + pixels.RowPitch * y;
            for (unsigned x = 0; x < image.Width; ++x) {
                for (int c = 0; c < 4; ++c) {
                    if (std::abs(int(row[x * 4 + c]) - int(expected[c])) > 1) {
                        std::fprintf(stderr, "frame %u pixel (%u,%u) channel %d expected %u got %u\n",
                                     frame, x, y, c, unsigned(expected[c]), unsigned(row[x * 4 + c]));
                        return 2;
                    }
                }
            }
        }
        context->Unmap(readback, 0);
    }
    target->Release();
    readback->Release();
    color->Release();
    context->Release();
    CHECK(device->GetDeviceRemovedReason());
    device->Release();
    std::puts("D3D11 readback passed: 32 frames of 137x79 pixels");
}
