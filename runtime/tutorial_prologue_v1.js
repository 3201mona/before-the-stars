/* Copyright © 2026 さつまいモナ（satumaimona）. 利用条件: ../LICENSE.txt */
(function () {
  'use strict';
  // Only action steps accept input on an existing game button.
  window.BTSPrologue = ({side, votes, stars, threshold, garrison, budget, politicalMonths, eligible}) => {
    const patriot = side === 'PATRIOT';
    const faction = patriot ? '独立派' : '王党派';
    const assembly = patriot ? '大陸会議' : '本国議会';
    const greeting = patriot
      ? '自由を求める皆様の熱い思いに、私、すっかり心を打たれております。\nぜひ、私にもお手伝いをさせてくださいませ。'
      : '私、本当は独立派の人々を応援しておりますが……。\n今回は特別に、王党派の皆様にもお教えいたしましょう。';
    return [
      {id:'welcome', title:'ご挨拶', text:'ンふぅ……。はじめまして、将軍。私、ラファイエットと申します。\n' + greeting},
      {id:'purpose', title:'ゲームの目的と勝ち方', text:'それでは将軍、まずはこのゲームの目的を確認しましょう。勝利するには**二つの方法**がございます。どちらを目指すかは将軍次第ですよぉ。'},
      {id:'chief', title:'勝ち方その1：総司令官撃破', text:'一つ目は、**敵の総司令官**が率いる**部隊を壊滅**させること。総司令官が戦死するか、捕虜になっても勝ちです。'},
      {id:'control', title:'勝ち方その2：戦略支配', examples:true,
        text:'もう一つは、多くの都市を味方につけること。**住民の支持**を得た都市を、部隊か守備隊で守る。これが「**戦略支配**」です。守備隊だけで守るなら、**' + garrison + '名以上**が必要ですよ。'},
      {id:'stars', title:'勝利に必要な星', target:'#pv-strategic',
        text:'大切な都市ほど、★が多くついています。今の' + faction + 'は★' + stars + '。月末に合計**★' + threshold + '以上**を確保し、**次の政治フェーズまで**保てば勝利です。'},
      {id:'recap', title:'二つの勝ち方まとめ', text:'なに、今すぐ全部覚えなくても結構です。**敵の総司令官を倒す**か、多くの都市で**人々の支持を得て、そこを守る**か。まずは、それだけで十分です。'},
      {id:'phases', title:'議会と毎月の指令', target:'#political-phase-title',
        text:'今は**政治フェーズ**です。' + politicalMonths.join('・') + '月に議会を開き、支援を求めます。\n閉会後は**指令フェーズ**。都市や部隊への命令は、**毎月**出せますよ。'},
      {id:'agenda', title:assembly + 'の議案', target:'#pv-category-tabs',
        text:'さて、こちらが' + (patriot ? 'アメリカ独立派' : 'イギリス王党派') + 'の政治フェーズ、' + assembly + 'の各議案となります。**軍資金や物資**を求めたり、**将軍を派遣**してもらったり。**外交**を進めれば、外国の援助も期待できます。'},
      {id:'votes', title:'州票と人々の支持', target:'#pv-votes',
        text:'議案提出には**州票**が必要ですよぉ。こちらが今の州票です。\n' + (!patriot && votes === 0 ? 'ンふぅ……。王党派を支持する州は、まだ一つもございません。現在は**0票**です。' : faction + 'は今、**' + votes + '票**を得ています。') +
          '各都市で人々の支持を集め、**州全体の世論**を味方につけると、その州の一票を得られますよ。'},
      {id:'required', title:'議案提出に必要な州票', target:'[data-proposal="' + budget.id + '"]', closest:'.proposal-row',
        progress:'10 / 11', text:'「' + budget.name + '」の提出に必要な州票は**' + budget.required_votes + '票**、手元には**' + votes + '票**。必要な票数は、議案ごとに違いますからねぇ。'},
      {id:'approval', title:'議案の可決見込み', progress:'10 / 11', target:'.proposal-row:has([data-proposal="' + budget.id + '"]) .proposal-chance',
        text:'こちらが可決見込みです。**議会の信任**が高いほど、議案も通りやすくなるのです。'},
      eligible && patriot
        ? {id:'select', hint:'「' + budget.name + '」の「選択」を押してください。', title:'軍資金を求める', progress:'11 / 11', action:true, proposal:budget.id, target:'[data-proposal="' + budget.id + '"]',
           text:'では将軍、**第1案**で軍資金を求めてみましょう。\n「**' + budget.name + '**」の「**選択**」を押して、金額をお確かめください。'}
        : {id:'close', hint:'「' + assembly + 'を閉会」を押してください。', title:assembly + 'を閉じる', progress:'11 / 11', action:true, target:'#political-phase-continue',
           text:(votes < budget.required_votes ? '今は票が足りません。まずは地元の支持を集めましょう。' : '今はこの予算案を提出できません。') +
             '\n「**' + assembly + 'を閉会**」を押して、指令フェーズへ進みましょう。'}
    ];
  };

  window.BTSCouncilLesson = {
    personnel(record) {
      const funds = record.budget_effect;
      const result = !record.approved ? '予算案は否決されました。軍資金は変わりません。' :
        funds ? '予算案が可決され、軍資金が**' + funds.military_funds_before.toLocaleString() + '**から**' +
          funds.military_funds_after.toLocaleString() + '**に増えました。良かったですねぇ。' : '予算案が可決されました。良かったですねぇ。';
      return {id:'personnel', hint:'「人事関連」を押してください。', title:'新しい部隊を率いる将軍', action:true, progress:'1 / 3',
        target:'#pv-category-tabs [data-category="PERSONNEL"]',
        text:result + '\nそれでは次の議案も出してみましょうか。新軍を編成するためには**予備役の指揮官**が必要です。議会に派遣を求めてみましょう。\n「**人事関連**」を選択してください。'};
    },
    dispatch:{id:'dispatch', hint:'「将軍派遣」の「選択」を押してください。', title:'将軍を迎える', action:true, back:true, progress:'2 / 3', proposal:'PAT_GENERAL_DISPATCH',
      target:'[data-proposal="PAT_GENERAL_DISPATCH"]',
      text:'「**将軍派遣**」を選びましょう。可決されれば、指揮官が**予備役に1名**加わります。'},
    choice(record, count) {
      const arrival = record.commander_event;
      const result = arrival ? '**' + arrival.commander_name + '**が加わり、予備役は**' + count + '名**です。' :
        (record.approved ? '予備役は**' + count + '名**です。' : '将軍派遣は否決されました。予備役は**' + count + '名**のままです。');
      return {id:'choice', hint:'「対外国交渉」か「軍需物資支援」をお選びください。', title:'外交か、前線への補給か', action:true, progress:'1 / 3',
        target:'#pv-category-tabs [data-category="FOREIGN"]', alternate:'#pv-category-tabs [data-category="SUPPLY"]',
        closest:'#pv-category-tabs',
        text:result + '\nそれでは次が最後の議案です。議会ごとに**3議案まで**提出できますからねぇ。お忘れなく。\n将来援助を受けるためならば「**対外国交渉**」を、今すぐ物資や食糧を補給するなら「**軍需物資支援**」をお選びください。'};
    },
    foreign:{id:'foreign', hint:'「対蘭戦時通商交渉」の「選択」を押してください。', title:'オランダとの通商', action:true, progress:'2 / 3', proposal:'PAT_DUTCH_TRADE',
      target:'[data-foreign-proposal="PAT_DUTCH_TRADE"]', back:true,
      text:'「**対蘭戦時通商交渉**」を選びましょう。交渉を重ねて**秘密援助**を取りつければ、海の向こうから補給が届きます。'},
    supply:{id:'supply', hint:'「軍需物資支援（小）」の「選択」を押してください。', title:'前線の食糧と物資', action:true, progress:'2 / 3', proposal:'PAT_ADDITIONAL_MILITARY_SUPPORT_SMALL',
      target:'[data-proposal="PAT_ADDITIONAL_MILITARY_SUPPORT_SMALL"]', back:true,
      text:'「**軍需物資支援（小）**」を選びましょう。兵の多い**ウスター**がおすすめです。次の画面で支援先を変更できますよ。'},
    limit(record, city) {
      let result;
      if (!record.approved) result = '残念ながら否決です。**否決でも1件**に数えます。';
      else if (record.foreign_effect) {
        const f = record.foreign_effect;
        result = 'オランダとの交渉が**' + f.before + '**から**' + f.after + '**に進みました。';
      } else result = '**' + city + '**への支援が決まりました。閉会時に届きます。';
      return {id:'limit', title:'今季の議案はここまでです', target:'#pv-proposal-prompt',
        text:result + '\nこれで**3件提出済み**です。**残り0件**ですから、今季はもう議案を出せません。'};
    },
    close:{id:'close', hint:'「大陸会議を閉会」を押してください。', title:'大陸会議を閉じる', action:true, target:'#political-phase-continue',
      text:'「**大陸会議を閉会**」を押して、指令フェーズへ進みましょう。'},
    submit(proposal) {
      const supply = proposal === this.supply.proposal;
      return {id:'submit', compact:true, action:true, back:true, progress:proposal==='PAT_BUDGET_SMALL'?'第1案':'3 / 3', target:'#proposal-detail-submit', cancel:'#proposal-detail-cancel',
        alternate:supply ? '#proposal-target-select' : null,
        title:supply ? '支援先と備蓄の空きを確認し「議案を提出」' :
          proposal==='PAT_BUDGET_SMALL' ? '金額を確認し「議案を提出」を押してください' : '可決見込みを確認し「議案を提出」'};
    },
    confirm:{id:'confirm', compact:true, action:true, target:'#political-close-execute', cancel:'#political-close-cancel',
      title:'閉会するには「実行」を押してください'},
    report:{id:'report', compact:true, action:true, target:'#adjutant-notice-confirm',
      title:'報告を読み「確認」を押してください'},
    command:{id:'command', title:'指令フェーズへ',
      text:'ンふぅ……。これで**政治フェーズ**はおしまいです。そしてここからは**指令フェーズ**になりますからねぇ。都市や部隊に命令を出してみましょう。'},
    unavailable:{id:'unavailable', title:'案内を終了します',
      text:'今はご案内した操作ができません。現在の戦況を保ったまま、将軍にお任せいたします。'}
  };
})();
