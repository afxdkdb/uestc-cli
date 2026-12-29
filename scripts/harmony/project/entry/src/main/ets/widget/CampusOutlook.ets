@Entry
@Component
struct CampusOutlook {
  @LocalStorageProp('heading') heading: string = '成电校园';
  @LocalStorageProp('time') time: string = '未开启';
  @LocalStorageProp('title') title: string = '打开应用设置卡片';
  @LocalStorageProp('detail') detail: string = '偏好 · 手机提醒与隐私';

  @LocalStorageProp('later') later: string = '';
  @LocalStorageProp('following') following: string = '';
  @LocalStorageProp('last') last: string = '';
  @LocalStorageProp('stamp') stamp: string = '';

  @Builder
  line(value: string) {
    if (value.length > 0) {
      Text(value).fontSize(13).fontColor('#3B4472').width('100%').padding(8)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .borderRadius(10).backgroundColor('#AAFFFFFF')
    }
  }

  @Builder
  action(label: string, target: string) {
    Text(label).fontSize(13).fontWeight(FontWeight.Medium).fontColor('#5146B4')
      .layoutWeight(1).textAlign(TextAlign.Center).height(39)
      .borderRadius(12).backgroundColor('#E6FFFFFF')
      .onClick(() => {
        postCardAction(this, { action: 'router', abilityName: 'EntryAbility', params: { campusTarget: target } });
      })
  }

  build() {
    Column({ space: 8 }) {
      Column({ space: 5 }) {
        Row({ space: 6 }) {
          Image($r('app.media.campus')).width(20).height(20)
          Text(this.heading).fontSize(13).fontColor('#5146B4').fontWeight(FontWeight.Medium)
        }.width('100%')
        Blank()
        Text(this.time).width('100%').fontSize(19).fontWeight(FontWeight.Bold)
          .fontColor('#342F80').maxLines(1).minFontSize(13).maxFontSize(19)
        Text(this.title).fontSize(15).fontColor('#16213C').fontWeight(FontWeight.Medium)
          .width('100%').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(this.detail).fontSize(12).fontColor('#526080').width('100%')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Blank()
        this.line(this.later)
        this.line(this.following)
        this.line(this.last)
        Text(this.stamp).fontSize(11).fontColor('#536185').width('100%').maxLines(1)
      }.width('100%').layoutWeight(1).alignItems(HorizontalAlign.Start)
      .onClick(() => {
        postCardAction(this, { action: 'router', abilityName: 'EntryAbility', params: { campusTarget: 'plan' } });
      })
      Row({ space: 6 }) {
        this.action('知识库', 'knowledge')
        this.action('学业规划', 'degree')
        this.action('待办', 'todos')
      }.width('100%')
    }.width('100%').height('100%').padding(14)
    .linearGradient({ angle: 135, colors: [['#ECEAFF', 0], ['#E6F9FA', 1]] })
  }
}
