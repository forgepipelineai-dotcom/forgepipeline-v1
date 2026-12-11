# 3T Send Log

## 3T Command Format
`3T: FirstName | phone | trade | look 1-13`

## Sends

| # | FirstName | Phone | Trade | Look | GIF | Link | SID | Status | Sent |
|---|-----------|-------|-------|------|-----|------|-----|--------|------|
| 1 | Trevor | +14043886888 | tax | 11 | meet-tara-11-animated.gif | /tara?for=Trevor&trade=tax | MMddfc72b458a7384ef031ba0b5cab8689 | delivered | 2026-12-11 |
| 2 | Tara | +14043866458 | tax | 1 | meet-tara-01-animated.gif | /tara?for=Tara&trade=tax | MMf3065e7b00c0ac7940d383ea5dc3ee4b | delivered | 2026-12-11 |

## Sending Window
8 AM – 9 PM ET only

## STOP / Opt-out
Twilio Messaging Service handles STOP opt-out automatically via MGe64a80f6397a71a1ecd155b107e80ff2

## GHL Tagging
Tag "3T sent" to be applied on each send (blocked currently: GHL PIT key lacks contacts scope — needs new PIT key with contacts write)

## Trade Keys
tax, roof, build, hvac, plumb, elec, pest, tree, ins, water, prop

## Looks (1-13)
meet-tara-{01..13}-animated.gif → /tara/img/

## Usage notes
- 3T command triggers animated GIF MMS + personalized link
- For Trevor to trigger a 3T send: message Rune: "3T: Name | phone | trade | look#"
- Link format: https://forgepipeline.online/tara?for=NAME&trade=TRADEKEY
