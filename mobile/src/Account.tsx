import { Globe, LogOut, Trash2 } from "lucide-react";
import { useState } from "react";
import app from "../app.config.json";
import { savedLook, saveLook, signOut, web, type Look } from "./api";
import { applyLook } from "./look";
import { Avatar, Chips, Head, Row, Section } from "./ui";

export default function Account({ email }: { email: string }) {
  const [look, setLook] = useState<Look>(savedLook);
  const [sure, setSure] = useState(false);
  return (
    <>
      <Head title="Account" />
      <main>
        <div className="card">
          <Row lead={<Avatar name={email} />} title={email} sub="Signed in" />
        </div>
        <Section title="Look">
          <Chips
            label="Look"
            items={[
              ["phone", "Same as phone"],
              ["light", "Light"],
              ["dark", "Dark"],
            ]}
            current={look}
            pick={(l) => (setLook(l), saveLook(l), applyLook())}
          />
          <p className="small soft">Text size follows your phone’s setting.</p>
        </Section>
        <Section title="More">
          <div className="card">
            <Row lead={<Globe size={24} aria-hidden />} title={`Open ${app.name} on the web`} sub="For weddings, invitations and Excel files. You sign in there too." href={web("/host?all=1")} />
            <Row lead={<LogOut size={24} aria-hidden />} title="Sign out" onClick={() => setSure(true)} />
            {sure && (
              <div className="pad" role="alertdialog" aria-label="Sign out?">
                <p>Signing out also deletes what’s saved on this phone.</p>
                <div className="acts" style={{ paddingTop: 12 }}>
                  <button type="button" className="btn" onClick={signOut}>
                    Sign out
                  </button>
                  <button type="button" className="btn line" onClick={() => setSure(false)}>
                    Stay signed in
                  </button>
                </div>
              </div>
            )}
            <Row lead={<Trash2 size={24} aria-hidden color="var(--err)" />} title={<span className="error">Delete my account</span>} sub="Opens the website, which shows what goes first." href={web("/account/delete")} />
          </div>
        </Section>
        <p className="small soft">
          Version {app.versionName}. For trying out: weddings, invitations, Excel files and printed slips are on the website.
        </p>
      </main>
    </>
  );
}
