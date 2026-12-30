// Exercise the production DXGI entry points using synthetic swapchains. No
// framework, screen mode changes, display capture or visible windows needed.
#include "../d3dmetal-sidecar/display-routing.mm"
#include <array>
#include <cassert>
#include <cstdio>

using namespace yaagl::pso::display;

namespace {
constexpr std::uintptr_t monitor = 0x100;
constexpr std::int32_t success = 7;
alignas(16) std::array<std::byte, 0x200> swapchain{}, output{}, second{};
void* ownerMethods[4]{};
void** owner = ownerMethods;
struct {
    void* object;
    void* interface;
} target{&owner, nullptr};
int calls;
bool haveMonitor = true;
void* expectedTarget = nullptr;

void* asInterface(void* object, const void* type) {
    assert(object == &owner);
    assert(type == &kNativeOutput);
    return output.data();
}

int queryDisplay(std::uintptr_t, std::uintptr_t requested, yaagl_d3dmetal_display* record) {
    if (!haveMonitor) return 0;
    record->monitor = requested ? requested : monitor;
    record->refresh_rate = 120;
    return 1;
}

std::int32_t __attribute__((ms_abi)) originalSet(void* chain, int, void* selected) {
    assert(chain == swapchain.data());
    os_unfair_lock_assert_not_owner(lockAt(chain, kSwapchainLock));
    assert(selected == expectedTarget);
    ++calls;
    return success;
}

std::int32_t __attribute__((ms_abi)) originalGet(void* chain, void** result) {
    assert(chain == swapchain.data());
    if (result) *result = &target.interface;
    return success;
}
} // namespace

int main() {
    ownerMethods[3] = reinterpret_cast<void*>(&asInterface);
    runtime.query = queryDisplay;
    runtime.originalSet = originalSet;
    runtime.originalGet = originalGet;
    auto* chain = swapchain.data();
    auto* display = output.data();
    store(display, kOutputMonitor, monitor);
    expectedTarget = &target.interface;
    // Before GetContainingOutput establishes an output the original method can
    // still handle an explicit target. Do not access a nonexistent monitor.
    assert(setFullscreenState(chain, 1, expectedTarget) == success && calls == 1);
    assert(load<void*>(chain, kOutput) == nullptr);
    void* result = nullptr;
    assert(getContainingOutput(chain, &result) == success && result == expectedTarget);
    assert(load<std::uint32_t>(display, kOutputRefresh) == 120);
    store(chain, kOutput, display);
    store(display, kOutputRefresh, 60u);
    assert(setFullscreenState(chain, 1, expectedTarget) == success && calls == 2);
    assert(load<std::uint32_t>(display, kOutputRefresh) == 120);
    // A bound but different output that cannot be switched is still refused.
    store(chain, kOutput, second.data());
    store(second.data(), kOutputMonitor, monitor + 1);
    assert(setFullscreenState(chain, 1, expectedTarget) == kInvalidCall && calls == 2);
    assert(load<void*>(chain, kOutput) == second.data());
    haveMonitor = false;
    assert(setFullscreenState(chain, 1, expectedTarget) == kInvalidCall && calls == 2);
    expectedTarget = nullptr;
    assert(setFullscreenState(chain, 1, nullptr) == success && calls == 3);
    assert(setFullscreenState(chain, 0, nullptr) == success && calls == 4);
    runtime.query = nullptr;
    expectedTarget = &target.interface;
    assert(setFullscreenState(chain, 1, expectedTarget) == success && calls == 5);
    puts("Display routing passed with no initial output, explicit targets and native fallback");
}
