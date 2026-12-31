# Applied migrations

The hub's database is production and has no staging copy. Migration files in `supabase/migrations/` are applied by hand,
one at a time, so the database's own migration table knows only a few of them. This file is the record: one row per file.

**Rules**

- A new migration file is committed together with its row here, status `pending`.
- When it is applied, change its row to `applied` with the date and how that was verified, in the same commit as any code
  that depends on it, or in a commit pushed with that code.
- `scripts/check-static.mjs` (run by CI and before every commit) fails when a migration file has no row, a row has no file,
  or a status is not one of the four below.

**Status**

- `applied`: applied to the live database on the date shown; the last column says how that was verified.
- `pending`: in the repo, not applied yet. Code that needs it must not go live first.
- `pre-ledger`: in the repo before this record began on 2026-12-19. Treated as applied; not individually verified.
- `not-applied`: deliberately never applied (superseded or abandoned); the last column says why.

| File | Status | Date | How we know |
|---|---|---|---|
| 001_init.sql | pre-ledger |  |  |
| 002_presentations_library.sql | pre-ledger |  |  |
| 002_trigger_metadata.sql | pre-ledger |  |  |
| 003_arena.sql | pre-ledger |  |  |
| 004_arena_typing_chart.sql | pre-ledger |  |  |
| 005_arena_chess.sql | pre-ledger |  |  |
| 006_arena_chess_online.sql | pre-ledger |  |  |
| 007_arena_chess_points_security_invoker.sql | pre-ledger |  |  |
| 008_diagnostic_drop_arena.sql | pre-ledger |  |  |
| 009_cadence.sql | pre-ledger |  |  |
| 010_cadence_history.sql | pre-ledger |  |  |
| 011_cadence_notify.sql | pre-ledger |  |  |
| 012_cadence_assignees.sql | pre-ledger |  |  |
| 013_cadence_more_boards.sql | pre-ledger |  |  |
| 014_cadence_card_scoping.sql | pre-ledger |  |  |
| 015_runway_snapshots.sql | pre-ledger |  |  |
| 016_cadence_team_lead.sql | pre-ledger |  |  |
| 017_online_reports_storage.sql | pre-ledger |  |  |
| 018_arena_scrabble.sql | pre-ledger |  |  |
| 019_arena_scrabble_submit_move.sql | pre-ledger |  |  |
| 020_arena_scrabble_settle.sql | pre-ledger |  |  |
| 021_arena_scrabble_multiplayer.sql | pre-ledger |  |  |
| 022_arena_scrabble_turn_timer.sql | pre-ledger |  |  |
| 023_arena_scrabble_end_turn_forfeit.sql | pre-ledger |  |  |
| 024_arena_scrabble_lobby_expiry.sql | pre-ledger |  |  |
| 025_arena_scrabble_points_security_invoker.sql | pre-ledger |  |  |
| 026_supabase_linter_fixes.sql | pre-ledger |  |  |
| 027_supabase_linter_fixes_round2.sql | pre-ledger |  |  |
| 028_online_reports_storage_lockdown.sql | pre-ledger |  |  |
| 029_presentation_images_storage.sql | pre-ledger |  |  |
| 030_reports_state_history.sql | pre-ledger |  |  |
| 031_client_errors.sql | pre-ledger |  |  |
| 032_reports_history_hardening.sql | pre-ledger |  |  |
| 033_report_images_storage.sql | pre-ledger |  |  |
| 034_arena_scrabble_free_swap.sql | pre-ledger |  |  |
| 035_arena_scrabble_shuffle_resign_freeswap.sql | pre-ledger |  |  |
| 036_arena_scrabble_fix_cross_word_scoring.sql | pre-ledger |  |  |
| 037_arena_scrabble_power_letter_deal.sql | pre-ledger |  |  |
| 038_arena_scrabble_void_game.sql | pre-ledger |  |  |
| 039_arena_scrabble_match_leftover.sql | pre-ledger |  |  |
| 040_report_data_cache.sql | pre-ledger |  |  |
| 041_presentation_decks.sql | pre-ledger |  |  |
| 042_report_sources.sql | pre-ledger |  |  |
| 043_arena_scrabble_rack_counts.sql | pre-ledger |  |  |
| 044_presentation_decks_dev_assign.sql | pre-ledger |  |  |
| 045_presentation_decks_created_by.sql | pre-ledger |  |  |
| 046_presentation_decks_admin_assign.sql | pre-ledger |  |  |
| 047_arena_chess_abandon_stale.sql | pre-ledger |  |  |
| 048_pm_tenant_applications.sql | pre-ledger |  |  |
| 049_region_dashboards.sql | pre-ledger |  |  |
| 050_research_data_pipeline.sql | pre-ledger |  |  |
| 051_research_data_states_metrics.sql | pre-ledger |  |  |
| 052_runway_config.sql | pre-ledger |  |  |
| 053_forge_data_status.sql | pre-ledger |  |  |
| 054_forge_cotality.sql | pre-ledger |  |  |
| 055_forge_industry.sql | pre-ledger |  |  |
| 056_forge_population_pyramid.sql | pre-ledger |  |  |
| 057_forge_arrears.sql | pre-ledger |  |  |
| 058_forge_national_only.sql | pre-ledger |  |  |
| 059_forge_monthly_price.sql | pre-ledger |  |  |
| 060_forge_commercial.sql | pre-ledger |  |  |
| 061_presentation_deck_coowners.sql | pre-ledger |  |  |
| 062_clock_image_bucket.sql | pre-ledger |  |  |
| 063_arena_scrabble_void_timeout.sql | pre-ledger |  |  |
| 064_forge_demand_inputs.sql | pre-ledger |  |  |
| 065_forge_demand_snapshots.sql | pre-ledger |  |  |
| 066_scorecards.sql | pre-ledger |  |  |
| 067_marilou_admin.sql | pre-ledger |  |  |
| 068_leads_tier.sql | pre-ledger |  |  |
| 069_marilou_leads.sql | pre-ledger |  |  |
| 070_leads_autoassign.sql | pre-ledger |  |  |
| 071_scorecards_leads_write.sql | pre-ledger |  |  |
| 072_scorecard_link_accounts.sql | pre-ledger |  |  |
| 073_scorecards_card_privacy.sql | pre-ledger |  |  |
| 074_scorecard_roster_privacy.sql | pre-ledger |  |  |
| 075_scorecard_notify_log.sql | pre-ledger |  |  |
| 076_forge_checked_at.sql | pre-ledger |  |  |
| 077_forge_data_status_seed.sql | pre-ledger |  |  |
| 078_report_pdf_links.sql | pre-ledger |  |  |
| 079_desktop_pins.sql | pre-ledger |  |  |
| 080_results_state.sql | pre-ledger |  |  |
| 081_hub_groups.sql | pre-ledger |  |  |
| 082_suburb_scores.sql | pre-ledger |  |  |
| 083_forge_cl_suburbs.sql | pre-ledger |  |  |
| 084_forge_replacement_cost.sql | pre-ledger |  |  |
| 085_suburb_market_index.sql | pre-ledger |  |  |
| 086_rdp_metric_catalog.sql | pre-ledger |  |  |
| 087_forge_cl_suburbs_namekey_idx.sql | pre-ledger |  |  |
| 089_tool_roles.sql | pre-ledger |  |  |
| 090_set_user_tier.sql | pre-ledger |  |  |
| 091_arena_skribbl.sql | pre-ledger |  |  |
| 092_arena_skribbl_void_game.sql | pre-ledger |  |  |
| 093_data_extractor_admins_group.sql | pre-ledger |  |  |
| 094_usage_telemetry.sql | pre-ledger |  |  |
| 095_usage_telemetry_v2.sql | pre-ledger |  |  |
| 096_client_errors_resolve.sql | pre-ledger |  |  |
| 097_books.sql | pre-ledger |  |  |
| 098_gslides_watch.sql | pre-ledger |  |  |
| 099_buyer_agent_group.sql | pre-ledger |  |  |
| 100_vr_workforce.sql | pre-ledger |  |  |
| 101_arena_scrabble_reset_placement_points.sql | pre-ledger |  |  |
| 102_investment_reports.sql | pre-ledger |  |  |
| 103_pipeline_checks.sql | pre-ledger |  |  |
| 104_ir_builder.sql | pre-ledger |  |  |
| 105_ir_evidence_storage.sql | pre-ledger |  |  |
| 106_ir_library_storage.sql | pre-ledger |  |  |
| 107_ir_builder_group_access.sql | pre-ledger |  |  |
| 108_scrabble_invite_fixes.sql | pre-ledger |  |  |
| 109_ir_read_for_presentations.sql | pre-ledger |  |  |
| 110_arena_match_delete.sql | pre-ledger |  |  |
| 111_rdp_rls_declared.sql | pre-ledger |  |  |
| 112_pin_function_search_path.sql | pre-ledger |  |  |
| 113_presentation_deck_lock.sql | pre-ledger |  |  |
| 114_presentation_pdf_cache.sql | pre-ledger |  |  |
| 115_revoke_anon_function_execute.sql | pre-ledger |  |  |
| 116_clock_image_private.sql | pre-ledger |  |  |
| 117_ir_files_delete_policy.sql | pre-ledger |  |  |
| 118_ir_published_guard.sql | pre-ledger |  |  |
| 119_clock_state_history.sql | pre-ledger |  |  |
| 120_arena_scrabble_pause.sql | pre-ledger |  |  |
| 121_academy.sql | pre-ledger |  |  |
| 122_arena_sudoku.sql | pre-ledger |  |  |
| 123_drop_pm_people.sql | pre-ledger |  |  |
| 124_arena_sudoku_twists.sql | pre-ledger |  |  |
| 125_arena_sudoku_pause.sql | pre-ledger |  |  |
| 126_sold_check.sql | pre-ledger |  |  |
| 127_client_pages.sql | pre-ledger |  |  |
| 128_presentation_deck_backups.sql | pre-ledger |  |  |
| 129_arena_scrabble_close_participant_update.sql | pre-ledger |  |  |
| 130_ir_state_templates.sql | pre-ledger |  |  |
| 131_irr_calculator.sql | pre-ledger |  |  |
| 132_arena_sudoku_freeze.sql | pre-ledger |  |  |
| 133_arena_scrabble_freeze.sql | pre-ledger |  |  |
| 134_brisbane_returns_page.sql | pre-ledger |  |  |
| 135_vr_workforce_y3.sql | pre-ledger |  |  |
| 136_irr_calculator_group_access.sql | pre-ledger |  |  |
| 137_rdp_metric_coverage.sql | pre-ledger |  |  |
| 138_performance_company_baseline.sql | applied | 2026-12 | verified live 2026-12-19: 'performance' is in the company baseline group |
| 139_valuation_engine.sql | applied | 2026-12-14 | verified live 2026-12-19: table valuation_jobs exists |
| 140_valuation_engine_progress.sql | applied | 2026-12-15 | verified live 2026-12-19: valuation_jobs.progress exists |
| 141_drop_unused_tables.sql | applied | 2026-12-29 | verified live 2026-12-29: os_announcements, os_events, runway_snapshots and rdp_civ are gone (104 public tables), no policy left behind |
| 142_delete_empty_groups.sql | applied | 2026-12-29 | verified live 2026-12-29: 7 groups left (5 empty ones gone), 62 profiles kept, the 5 members became unassigned |
| 143_remove_arena_tool_keys.sql | applied | 2026-12-29 | verified live 2026-12-29: no Arena key in any group row (baseline 18 -> 12 tools, admins 36 -> 32), order kept, the other five rows unchanged |
| 144_drop_arena_tables.sql | applied | 2026-12-29 | verified live 2026-12-29: 73 public tables (was 104), 7 views (was 18), 34 functions (was 140, the same 34 non-game names); only arena_chess_matches (3 rows) and arena_typing_scores (31 rows) remain, held on purpose |
| 145_drop_last_arena_tables.sql | applied | 2026-12-29 | verified live 2026-12-29: no arena_*, scrabble or skribbl table, view or sequence left; 71 public tables, 34 functions unchanged |
| 146_two_access_levels.sql | applied | 2026-12-29 | verified live 2026-12-29: 2 group rows left (company_baseline, admins); the admins row holds 34 tools (its 32 plus the 2 it only had through the baseline), order kept, no duplicate; baseline unchanged; 62 profiles kept, 35 members of the five deleted groups became unassigned |
| 147_video_covers_bucket.sql | applied | 2026-12-31 | verified live 2026-12-31: bucket video-covers exists, private, 1 MB limit, JPEG only; its three policies on storage.objects (read to signed-in staff, insert and delete to is_writer()); 8 buckets (was 7), 32 storage policies |
