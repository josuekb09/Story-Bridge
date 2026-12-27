# Testing Story Bridge on a real phone

This list checks what a computer cannot: phone notifications, emails and WhatsApp previews. You do not need to be a developer. It takes about 40 minutes, and most of that is waiting.

## Before you start

You need:

- your phone, with your own Story Bridge account and **one public story of yours**
- a second phone or computer, with a **second account** (another email address). A friend can help.
- WhatsApp

Good to know:

- **Test between 07:15 and 20:30, South African time.** Nothing is sent from 21:00 to 07:00.
- **Your own actions never notify you.** The second account must do them.
- **You get at most one phone notification and one email a day.** If a test fails, fix the cause and try again the next day.
- After a reaction, wait **20 minutes**. The site waits 10 minutes to group reactions, then checks every 5 minutes.
- The site sleeps when nobody uses it. The first page can take a minute.

**If something fails, send:** the number of the step, a screenshot, the time, your phone model, the browser, and which account you used. Never send a password, a sign-in code, or anything from the Render page.

---

## Part 1: is it switched on?

1. Open https://story-bridge.onrender.com/ai and scroll to **Not AI: notifications**.
   - **You should see:** "On your phone: working" and "By email: working".
   - **If it says "not set up at the moment":** the keys on Render are missing or were copied badly. Open Render, then Logs, and look for the line that starts with `notifications:`. It gives the reason and shows no key. Send that line.

## Part 2: notifications on your phone

**On iPhone** (iOS 16.4 or newer):

2. Open the site in **Safari**. Tap the Share button, then **Add to Home Screen**, then **Add**.
   - **You should see:** a Story Bridge icon on your Home Screen.
3. Close Safari. Open Story Bridge **from that icon** and sign in again. This is normal: the icon keeps its own sign-in.

**On Android:** open the site in Chrome and sign in. Skip steps 2 and 3.

4. Open your profile and find **When people respond to your stories**.
5. Tap **Notify me on this phone**. When the phone asks, tap **Allow**.
   - **You should see:** the button now says "Stop notifications on this phone".
   - **If you see "On iPhone, first add Story Bridge to your Home Screen":** you opened it in Safari. Go back to step 3.
   - **If you see "Your browser blocks notifications":** allow Story Bridge in the phone's notification settings, then try again.

## Part 3: email

6. In the same place, tick **Email me when people respond**.
   - **You should see:** the box stays ticked after you reload the page.

## Part 4: a second account responds

7. With the **second account**, open your public story and tap **I learned something**.
   - **You should see, the first time:** a note that says the name will be shown. Tap **OK, react**. The number next to the button goes up by one.
   - Tap the line with the number of reactions. **You should see:** the name of the second account. Reactions made before 27 December 2026 are only counted ("and 2 others") and never named.
8. With the second account, write a few words under **Comments** and tap **Send**.
   - **You should see:** the comment at once, with the name. If you chose "I approve each one first" for this story: "Only you and the author can see this comment, until the author accepts it."
9. Lock your own phone and wait **20 minutes**. Do not open the notification inside Story Bridge first: what you have already read is not sent.
   - **You should see:** one notification. Because two things happened, it says "You have 2 new notifications."
10. Tap it.
    - **You should see:** the list. Both the comment and the reaction **say who it was**. For a reaction made before 27 December 2026, it says "Someone" and never a name.
11. Check your email, and the spam folder.
    - **You should see:** one email, "News about your stories", with the same two lines and a link to stop these emails.
    - **If it never comes but the phone worked:** send the `notifications:` line from the Render log (step 1).

## Part 5: the address must be confirmed

12. Sign out on the second device. Choose **Email me a code** and enter an address you own that has never been used here. **Do not enter the code.**
    - **You should see:** the email with the code, and nothing else, not even the next day. Until the code is entered, there is no account to write to.
13. Now enter the code.
    - **You should see:** you are signed in. Emails about stories are still off until you say yes.

## Part 6: the link to stop emails

14. Open the email from step 11 in a **private browser window**, where you are not signed in, and tap **Stop these emails**.
    - **You should see:** a page that says "Emails are off", without signing in.
15. Go back to your profile and reload it.
    - **You should see:** the email box is no longer ticked. Phone notifications are not affected.

## Part 6b: a message to the storyteller

- With **your** account, open your profile, then **Account**, and tick **People may ask to contact me**.
- With the **second account**, open your public story and tap **Message the storyteller**. Write a few words and send.
  - **You should see:** "Your request is sent", and no way to write a second message.
- With your account, open **Messages** in the menu of your photo and tap **Accept**. Write to each other.
  - **You should see:** each message on the other device within 20 seconds, when the conversation is open there. A notification says who wrote, **never what they wrote**.
- On a story you published as **Community member**, the button must **not** be there. If it is, send a screenshot at once.

## Part 7: WhatsApp preview

WhatsApp remembers old previews. Use a story whose link you have never sent before, or add `?test=1` to the end of the link, then `?test=2` the next time.

16. **Public story.** Paste its link into a WhatsApp chat with yourself. Wait for the card before you send it.
    - **You should see:** a picture, the title, the language, and the start of the story ending in "…".
    - **You should never see:** the whole story, or an email address.
17. **Private story.** With your own account, open one of your stories set to **Only me**. Copy the address and paste it into WhatsApp.
    - **You should see:** a neutral Story Bridge card, with no title, no text, no photo from the story and no name.
    - **If you see anything from the story:** stop and send a screenshot at once. This is the most important check here.
18. If you have just changed a public story to private, wait 2 minutes before you test it. A card already sent in a chat stays there: Story Bridge cannot remove it.

## Part 8: what "nothing happens" should look like

19. After **21:00**, let the second account tap **Thank you** on your story.
    - **You should see:** the number on the story goes up. In the app, the bell shows it when you open the site. Your phone stays silent and no email comes. **This is correct.**
20. Do nothing until the next morning.
    - **You should see:** one notification after 07:00, when the site is awake, if you have not read the news in the app before that.
21. React to **your own** story.
    - **You should see:** the number goes up, and no notification at all. **This is correct.**

---

## Result

| Part | Works? | Notes |
|---|---|---|
| 1. Switched on | | |
| 2. Phone | | |
| 3. Email choice | | |
| 4. Second account | | |
| 5. Confirmed address | | |
| 6. Stop link | | |
| 7. Public preview | | |
| 7. Private preview | | |
| 8. Quiet hours | | |
