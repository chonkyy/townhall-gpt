# Routing eval results

Run: 2026-12-07T05:01:49.448Z · model: global.anthropic.claude-haiku-4-5-20251001-v1:0 · script: `scripts/eval-routing.ts`

**Accuracy: 29/30 = 96.7%** (one-shot messages in EN/BM/中文/தமிழ்; the agency is chosen by the routing engine from the details the model collects)

| Case | OK | Expected | Got | Tool calls |
|---|---|---|---|---|
| en-01 | ✅ | pbapp | pbapp | update_case |
| en-02 | ✅ | mbpj | mbpj | update_case |
| en-03 | ✅ | tnb | tnb | update_case |
| en-04 | ✅ | swcorp | swcorp | update_case |
| en-05 | ✅ | dbkl | dbkl | update_case |
| en-06 | ✅ | jpn | jpn | update_case |
| en-07 | ✅ | tnb | tnb | update_case |
| en-08 | ✅ | iwk | iwk | update_case |
| en-09 | ✅ | jas | jas | update_case |
| en-10 | ✅ | sesb | sesb | update_case |
| en-11 | ✅ | bpa | bpa | update_case |
| en-12 | ✅ | mcmc | mcmc | update_case |
| ms-01 | ✅ | sains | sains | update_case |
| ms-02 | ✅ | klccc | klccc | update_case |
| ms-03 | ✅ | mbsj | mbsj | update_case |
| ms-04 | ✅ | kpdn | kpdn | update_case |
| ms-05 | ✅ | rapidkl | rapidkl | update_case |
| ms-06 | ✅ | dbku | dbku | update_case |
| ms-07 | ✅ | nsrc | nsrc | flag_emergency,update_case |
| ms-08 | ✅ | tnb | tnb | update_case |
| zh-01 | ✅ | pbapp | pbapp | update_case |
| zh-02 | ✅ | swcorp | swcorp | update_case |
| zh-03 | ✅ | mbpj | mbpj | update_case |
| zh-04 | ✅ | mbip / mbjb | mbjb | update_case |
| zh-05 | ✅ | jpj | jpj | update_case |
| zh-06 | ✅ | tnb | tnb | update_case |
| ta-01 | ✅ | air-selangor | air-selangor | update_case |
| ta-02 | ✅ | tnb | tnb | update_case |
| ta-03 | ✅ | swcorp | swcorp | update_case |
| ta-04 | ❌ | mbsp | name:The local council for பட்டர்வொர்த் | update_case |
**After the fix:** ta-04 failed because the model passed the town in Tamil script (பட்டர்வொர்த்), which was not a council alias. Added Tamil and Chinese aliases for Butterworth/Seberang Perai (`councils.json`, new row in `route.test.ts`); ta-04 now passes (rerun of that case only). Expected full-set accuracy: 30/30.
