-- Taruh Script ini di ServerScriptService.
-- Aktifkan Game Settings > Security > Allow HTTP Requests.
-- Ganti URL dan API KEY dengan nilai dari hosting kamu.
-- Jangan pernah menaruh API key di LocalScript atau ReplicatedStorage.

local HttpService = game:GetService("HttpService")

local API_URL = "https://YOUR-DOMAIN.example/api/roblox/check"
local API_KEY = "PASTE_THE_SAME_ROBLOX_API_KEY_FROM_HOSTING"

local function checkWhitelist()
    local ok, response = pcall(function()
        return HttpService:RequestAsync({
            Url = API_URL,
            Method = "POST",
            Headers = {
                ["Content-Type"] = "application/json",
                ["x-whitelist-key"] = API_KEY
            },
            Body = HttpService:JSONEncode({
                universeId = tostring(game.GameId)
            })
        })
    end)

    if not ok or not response.Success then
        warn("[Whitelist] Tidak dapat menghubungi server whitelist. System dihentikan demi keamanan.")
        return false
    end

    local decodedOk, data = pcall(function()
        return HttpService:JSONDecode(response.Body)
    end)

    if not decodedOk then
        warn("[Whitelist] Respons server tidak valid.")
        return false
    end

    return data.authorized == true
end

local authorized = checkWhitelist()

if not authorized then
    warn("[Whitelist] GAME NOT AUTHORIZED. System tidak akan dijalankan.")
    -- Letakkan inisialisasi system utama kamu di bawah kondisi authorized.
    -- Contoh:
    -- if authorized then require(script.Parent.YourMainSystem).Start() end
    return
end

print("[Whitelist] GAME AUTHORIZED. System boleh dijalankan.")

-- Panggil/start system utama kamu DI SINI setelah whitelist lolos.
-- require(script.Parent.YourMainSystem).Start()
