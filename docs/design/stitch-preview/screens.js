// The register: every Stitch screen, its group, its viewport and the states worth jumping to.
// `states`: [label, "selector|selector"] = the buttons the previewer presses for you, in order.
(function () {
  const W = { desktop: 1280, mobile: 390 };
  const mr = ["मराठी", "#btn-lang-mr"];
  const groups = [
    ["Entry and setup", [
      ["Landing", "landing_page_desktop", "landing_page_mobile"],
      ["Sign in and create account", "sign_in_create_account_desktop", "sign_in_create_account_mobile", { both: [["Create account", "#tab-signup"]] }],
      ["All events", "all_events_desktop", "all_events_mobile"],
      ["Create an event", "create_an_event_desktop", "create_an_event_mobile", { desktop: [["Wedding", "[data-kind=wedding]"], ["Puja", "[data-kind=puja]"], ["Office event", "[data-kind=office]"]] }],
    ]],
    ["Event kinds", [
      ["Wedding (Celebrations home)", "celebrations_ledger_desktop", "celebrations_ledger_mobile", { mobile: [["Menu", "#btn-open-menu"]] }],
      ["Birthday", "birthday_aarav_turns_5_desktop", "birthday_aarav_turns_5_mobile", { desktop: [["Family", "[data-group=Family]"], ["School", "[data-group=School]"]], mobile: [["Menu", "#btn-open-menu"]] }],
      ["Housewarming", "housewarming_kulkarni_new_home_desktop", "housewarming_kulkarni_new_home_mobile", { mobile: [["Menu", "#btn-open-menu"]] }],
      ["Get-together", "get_together_class_of_2001_reunion_desktop", "get_together_class_of_2001_reunion_mobile", { mobile: [["Menu", "#btn-open-menu"]] }],
      ["Naming ceremony", "naming_ceremony_neha_amit_s_baby_desktop", "naming_ceremony_neha_amit_s_baby_mobile", { mobile: [["Menu", "#btn-open-menu"]] }],
      ["Puja", "puja_satyanarayan_puja_desktop", "puja_satyanarayan_puja_mobile", { mobile: [["Menu", "#btn-open-menu"]] }],
      ["Office event", "office_event_sahyadri_tech_dinner_desktop", "office_event_sahyadri_tech_dinner_mobile", { mobile: [["Menu", "#btn-open-menu"]] }],
      ["Something else", "something_else_golden_jubilee_desktop", "something_else_golden_jubilee_mobile", { mobile: [["Menu", "#btn-open-menu"]] }],
    ]],
    ["Host management", [
      ["Guest list", "guest_list_slips_desktop", "guest_list_slips_mobile", { desktop: [["Print slips", "[data-subtab=slips]"], ["Slip language", "[data-subtab=language]"], ["Add a family", "#btn-add-family"]], mobile: [["Print slips", "[data-mtab=slips]"], ["Menu", "#btn-open-menu"]] }],
      ["Excel import and row-fixer", "excel_import_row_fixer_desktop", null, { desktop: [["Group added", "#btn-add-group"]] }],
      ["Family detail and reply", "family_detail_reply_desktop", "family_detail_reply_mobile"],
      ["WhatsApp invitations", "whatsapp_distribution_desktop", "whatsapp_distribution_mobile", { desktop: [["Sending", "#btn-send-ticked"], ["Message", "[data-watab=message]"], ["Time spent chasing", "[data-watab=chasing]"]] }],
      ["WhatsApp message editor", "whatsapp_message_editor_desktop", null, { desktop: [["मराठी", "#tab-mr"]] }],
      ["Printed QR slips", "printed_qr_slips_desktop", "printed_qr_slips_mobile"],
      ["Money and shared expenses", "money_shared_expenses_desktop", "money_shared_expenses_mobile", { both: [["Single payer", "[data-moneytab=single]"]], desktop: [["Wedding sides", "[data-moneytab=wedding]"]] }],
      ["Plan and caterer numbers", "plan_caterer_numbers_desktop", "plan_caterer_numbers_mobile", { desktop: [["Numbers frozen", "#freeze-btn"]] }],
      ["Event settings and co-owners", "event_settings_co_owners_desktop", "event_settings_co_owners_mobile"],
    ]],
    ["Guest flows", [
      ["Invite check", null, "guest_invite_check_mobile", { mobile: [["मराठी", "#btn-lang-toggle"], ["Not us", "#btn-not-us"], ["Number sent", "#btn-not-us|#btn-send-number"]] }],
      ["Guest link edge states", null, "guest_link_states_mobile"],
      ["Wedding reply", null, "guest_rsvp_form_mobile", { mobile: [["मराठी", "#btn-rsvp-lang"], ["Reply sent", "#btn-submit-reply"]] }],
      ["Birthday reply, with children", null, "guest_rsvp_birthday_children_mobile", { mobile: [mr, ["Reply sent", "#btn-submit-yes"]] }],
      ["Housewarming reply, with arrival", null, "guest_rsvp_housewarming_arrival_mobile", { mobile: [mr, ["Reply sent", "#btn-submit-reply"]] }],
      ["Office reply, with plus-one", null, "guest_rsvp_office_plus_one_mobile", { mobile: [mr, ["Just me", "#btn-just-me"], ["Reply sent", "#btn-submit-yes"]] }],
      ["Guest split-bill view", null, "guest_split_bill_view_mobile", { mobile: [["Pay", "#btn-open-pay"], ["Payment sent", "#btn-open-pay|#btn-paid-upi"], ["Add an expense", "#btn-open-add"]] }],
    ]],
  ];
  const screens = [];
  for (const [group, list] of groups)
    for (const [title, desktop, mobile, st = {}] of list)
      for (const [viewport, id] of [["desktop", desktop], ["mobile", mobile]])
        if (id) screens.push({ id, title, group, viewport, width: W[viewport], pair: viewport === "desktop" ? mobile : desktop, states: [...(st.both || []), ...(st[viewport] || [])] });
  globalThis.PANGAT_SCREENS = { groups: groups.map((g) => g[0]), viewports: W, screens };
})();
